import { saveKeyValuePairs } from "~/database/utils";
import { isFieldInput, validateFields } from "~/utils/config-values";

import type { Route } from "./+types/config";

export async function action({ request, params }: Route.ActionArgs) {
	if (request.method !== "PUT") {
		return Response.json(
			{ status: "error", message: "Unsupported request method" },
			{ status: 405 },
		);
	}

	const projectId = Number.parseInt(params.projectId, 10);
	if (!projectId) {
		return Response.json(
			{ status: "error", message: "Invalid project ID" },
			{ status: 400 },
		);
	}

	const body = await request.json().catch(() => null);
	const fields: unknown = body?.fields;
	if (!Array.isArray(fields) || !fields.every(isFieldInput)) {
		return Response.json(
			{ status: "error", message: "Body must be { fields: FieldInput[] }" },
			{ status: 400 },
		);
	}

	const errors = validateFields(fields);
	if (errors.length > 0) {
		return Response.json(
			{ status: "error", message: "Invalid config.", errors },
			{ status: 400 },
		);
	}

	const result = saveKeyValuePairs(projectId, fields);
	return Response.json(result, {
		status: result.status === "success" ? 200 : 500,
	});
}
