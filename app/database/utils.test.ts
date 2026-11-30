import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";

import type { FieldInput } from "~/utils/config-values";

import { db } from "./config.server";
import { keyValuePairs, projects, voltages } from "./schema.server";
import { deleteProject, getProjects, saveKeyValuePairs } from "./utils";

const field = (key: string, overrides: Partial<FieldInput> = {}) => ({
	label: key,
	key,
	type: "string" as const,
	value: `${key}-value`,
	enabled: true,
	secret: false,
	...overrides,
});

const createProject = (name: string) =>
	db.insert(projects).values({ name }).returning().get().id;

const rowsOf = (projectId: number) =>
	db
		.select()
		.from(keyValuePairs)
		.where(eq(keyValuePairs.projectId, projectId))
		.all();

/** Saves, then returns the saved rows as the form would send them back. */
const save = (projectId: number, fields: FieldInput[]) => {
	const result = saveKeyValuePairs(projectId, fields);
	if (result.status !== "success") throw new Error(result.message);
	return result.rows.map(({ id, label, key, type, value, enabled, secret }) => ({
		id,
		label,
		key,
		type,
		value,
		enabled: Boolean(enabled),
		secret,
	}));
};

let projectA: number;
let projectB: number;

beforeEach(() => {
	db.delete(keyValuePairs).run();
	db.delete(voltages).run();
	db.delete(projects).run();
	projectA = createProject("A");
	projectB = createProject("B");
});

describe("saveKeyValuePairs", () => {
	it("returns new rows with their ids, so saving again creates nothing", () => {
		const first = save(projectA, [field("a"), field("b")]);
		expect(first.every((r) => r.id > 0)).toBe(true);

		const second = save(projectA, first);
		const third = save(projectA, second);

		expect(third.map((r) => r.id)).toEqual(first.map((r) => r.id));
		expect(rowsOf(projectA)).toHaveLength(2);
	});

	it("updates, inserts and deletes to match the list", () => {
		const [a, b] = save(projectA, [field("a"), field("b")]);

		const rows = save(projectA, [{ ...a, value: "changed" }, field("c")]);

		expect(rows.map((r) => [r.key, r.value])).toEqual([
			["a", "changed"],
			["c", "c-value"],
		]);
		expect(rows.some((r) => r.id === b.id)).toBe(false);
	});

	it("never touches another project's rows", () => {
		const [bRow] = save(projectB, [field("b")]);

		// Deleting everything in A, and sending B's row id with A's data
		save(projectA, []);
		const rows = save(projectA, [{ ...field("hijack"), id: bRow.id }]);

		expect(rowsOf(projectB)).toMatchObject([{ id: bRow.id, key: "b" }]);
		// The unknown id is saved as a new row of project A
		expect(rows).toMatchObject([{ key: "hijack" }]);
		expect(rows[0].id).not.toBe(bRow.id);
	});

	it("stores type, secret and trimmed keys", () => {
		const [row] = save(projectA, [
			field(" token ", { type: "string", secret: true }),
		]);

		expect(row).toMatchObject({ key: "token", type: "string", secret: true });
	});
});

describe("deleteProject", () => {
	it("deletes the project with its config and readings", () => {
		save(projectA, [field("a")]);
		db.insert(voltages).values({ projectId: projectA, reading: 3.9 }).run();
		save(projectB, [field("b")]);

		expect(deleteProject(projectA).status).toBe("success");

		expect(db.select().from(projects).all().map((p) => p.id)).toEqual([
			projectB,
		]);
		expect(rowsOf(projectA)).toHaveLength(0);
		expect(db.select().from(voltages).all()).toHaveLength(0);
		expect(rowsOf(projectB)).toHaveLength(1);
	});

	it("rolls back everything when a step fails", () => {
		save(projectA, [field("a")]);
		db.insert(voltages).values({ projectId: projectA, reading: 3.9 }).run();

		// Make the final step (deleting the project row) fail
		db.run("CREATE TRIGGER block BEFORE DELETE ON projects BEGIN SELECT RAISE(ABORT, 'blocked'); END");
		try {
			expect(deleteProject(projectA).status).toBe("error");
		} finally {
			db.run("DROP TRIGGER block");
		}

		expect(rowsOf(projectA)).toHaveLength(1);
		expect(db.select().from(voltages).all()).toHaveLength(1);
	});
});

describe("getProjects", () => {
	it("includes config rows and the latest reading time per project", async () => {
		save(projectA, [field("a")]);
		db.insert(voltages)
			.values([
				{ projectId: projectA, reading: 4, createdAt: "2025-01-01 10:00:00" },
				{ projectId: projectA, reading: 3.9, createdAt: "2025-02-01 10:00:00" },
			])
			.run();

		const all = await getProjects();
		const a = all.find((p) => p.id === projectA);
		const b = all.find((p) => p.id === projectB);

		expect(a?.keyValuePairs.map((kv) => kv.key)).toEqual(["a"]);
		expect(a?.latestVoltageAt).toBe("2025-02-01 10:00:00");
		expect(b?.latestVoltageAt).toBeNull();
	});
});
