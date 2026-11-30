import { getKeyValuePairs } from "~/database/utils";
import { toDeviceConfig } from "~/utils/config-values";

import type { Route } from "./+types";

export async function loader({ params }: Route.LoaderArgs) {
	const projectId = Number.parseInt(params.projectId, 10);

	if (!projectId) {
		return Response.json(
			{ status: "error", message: "Invalid project ID" },
			{ status: 400 },
		);
	}

	return Response.json(toDeviceConfig(await getKeyValuePairs(projectId)));
}
