import { createVoltageReading, getVoltageReadings } from "~/database/utils";
import type { Route } from "./+types";

const badRequest = (message: string) =>
	Response.json({ status: "error", message }, { status: 400 });

export async function action({ request, params }: Route.ActionArgs) {
	const projectId = Number.parseInt(params.projectId, 10);
	if (!projectId) return badRequest("Invalid project ID");

	const data = await request.json().catch(() => null);
	if (typeof data !== "object" || data === null) {
		return badRequest("Body must be { reading: number }");
	}

	// Devices also send projectId in the body; when present it must match the URL
	if (data.projectId !== undefined && Number(data.projectId) !== projectId) {
		return badRequest("Project ID in request does not match URL parameter");
	}

	const raw: unknown = data.reading;
	const reading =
		typeof raw === "number" || (typeof raw === "string" && raw.trim() !== "")
			? Number(raw)
			: Number.NaN;
	if (!Number.isFinite(reading)) {
		return badRequest("reading must be a number");
	}

	return await createVoltageReading({ projectId, reading });
}

export async function loader({ params }: Route.LoaderArgs) {
	const projectId = Number.parseInt(params.projectId, 10);
	if (!projectId) return badRequest("Invalid project ID");

	return await getVoltageReadings(projectId);
}
