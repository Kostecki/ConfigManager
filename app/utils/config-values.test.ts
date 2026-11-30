import { describe, expect, it } from "vitest";

import {
	type FieldInput,
	isFieldInput,
	parseSubFields,
	toDeviceConfig,
	validateFields,
} from "./config-values";

const field = (overrides: Partial<FieldInput>): FieldInput => ({
	label: "",
	key: "key",
	type: "string",
	value: "",
	enabled: true,
	secret: false,
	...overrides,
});

const object = (subFields: unknown[]) => JSON.stringify(subFields);

describe("toDeviceConfig", () => {
	it("parses each type into real JSON values", () => {
		expect(
			toDeviceConfig([
				field({ key: "name", value: "oven" }),
				field({ key: "interval", type: "number", value: "10000" }),
				field({ key: "speed", type: "number", value: "0.75" }),
				field({ key: "on", type: "boolean", value: "true" }),
				field({ key: "off", type: "boolean", value: "false" }),
			]),
		).toEqual({
			name: "oven",
			interval: 10000,
			speed: 0.75,
			on: true,
			off: false,
		});
	});

	it("nests object entries with typed sub-fields, in order", () => {
		const config = toDeviceConfig([
			field({
				key: "led",
				type: "object",
				value: object([
					{ key: "color", type: "string", value: "#ff0000" },
					{ key: "width", type: "number", value: "20" },
					{ key: "on", type: "boolean", value: "true" },
				]),
			}),
		]);

		expect(config).toEqual({ led: { color: "#ff0000", width: 20, on: true } });
		expect(Object.keys(config.led as object)).toEqual(["color", "width", "on"]);
	});

	it("leaves out disabled entries", () => {
		expect(
			toDeviceConfig([
				field({ key: "a", value: "1", enabled: true }),
				field({ key: "b", value: "2", enabled: false }),
				{ key: "c", type: "string", value: "3", enabled: null },
			]),
		).toEqual({ a: "1" });
	});

	it("includes secret values: hiding them is only a UI concern", () => {
		expect(
			toDeviceConfig([field({ key: "token", value: "abc", secret: true })]),
		).toEqual({ token: "abc" });
	});

	it("turns a malformed object into an empty one instead of throwing", () => {
		expect(
			toDeviceConfig([field({ key: "led", type: "object", value: "{oops" })]),
		).toEqual({ led: {} });
	});
});

describe("validateFields", () => {
	it("accepts a valid config", () => {
		expect(
			validateFields([
				field({ key: "a" }),
				field({ key: "b", type: "number", value: "-1.5" }),
				field({
					key: "c",
					type: "object",
					value: object([{ key: "x", type: "number", value: "1" }]),
				}),
			]),
		).toEqual([]);
	});

	it("requires a key", () => {
		expect(validateFields([field({ key: "  " })])).toEqual([
			{ index: 0, path: "key", message: "Key is required" },
		]);
	});

	it("rejects duplicate keys, ignoring surrounding whitespace", () => {
		expect(
			validateFields([field({ key: "led" }), field({ key: " led " })]),
		).toEqual([{ index: 1, path: "key", message: "Duplicate key" }]);
	});

	it.each(["", "abc", "1e", "Infinity"])("rejects %j as a number", (value) => {
		expect(validateFields([field({ type: "number", value })])).toEqual([
			{ index: 0, path: "value", message: "Must be a number" },
		]);
	});

	it("checks sub-fields of an object", () => {
		const value = object([
			{ key: "w", type: "number", value: "x" },
			{ key: "w", type: "string", value: "" },
			{ key: "", type: "string", value: "" },
		]);

		expect(validateFields([field({ type: "object", value })])).toEqual([
			{ index: 0, subIndex: 0, path: "value", message: "Must be a number" },
			{ index: 0, subIndex: 1, path: "key", message: "Duplicate key" },
			{ index: 0, subIndex: 2, path: "key", message: "Key is required" },
		]);
	});

	it("rejects a malformed object value", () => {
		expect(validateFields([field({ type: "object", value: "{}" })])).toEqual([
			{ index: 0, path: "value", message: "Invalid object" },
		]);
	});
});

describe("parseSubFields", () => {
	it.each([
		["not JSON", "{oops"],
		["not an array", '{"key":"a"}'],
		["an object sub-field", object([{ key: "a", type: "object", value: "" }])],
		["a non-string value", object([{ key: "a", type: "number", value: 1 }])],
	])("returns null for %s", (_, raw) => {
		expect(parseSubFields(raw)).toBeNull();
	});
});

describe("isFieldInput", () => {
	it("accepts a complete field, with or without id", () => {
		expect(isFieldInput(field({}))).toBe(true);
		expect(isFieldInput(field({ id: 3 }))).toBe(true);
	});

	it.each([
		["null", null],
		["a missing key", { ...field({}), key: undefined }],
		["an unknown type", { ...field({}), type: "date" }],
		["a non-boolean enabled", { ...field({}), enabled: "true" }],
		["a non-positive id", field({ id: 0 })],
	])("rejects %s", (_, value) => {
		expect(isFieldInput(value)).toBe(false);
	});
});
