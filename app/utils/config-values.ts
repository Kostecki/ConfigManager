export const VALUE_TYPES = ["string", "number", "boolean", "object"] as const;
export type ValueType = (typeof VALUE_TYPES)[number];
export type ScalarType = Exclude<ValueType, "object">;

export type SubField = {
	key: string;
	type: ScalarType;
	value: string;
};

/** One config entry as sent to `PUT /api/projects/:projectId/config`. */
export type FieldInput = {
	id?: number;
	label: string;
	key: string;
	type: ValueType;
	/** Raw scalar string, or a JSON array of SubField for `object`. */
	value: string;
	enabled: boolean;
	secret: boolean;
};

export type FieldError = {
	/** Index in the submitted list. */
	index: number;
	/** Index of the sub-field inside an object entry. */
	subIndex?: number;
	path: "key" | "value";
	message: string;
};

export const defaultValue = (type: ValueType): string => {
	switch (type) {
		case "number":
			return "0";
		case "boolean":
			return "false";
		case "object":
			return "[]";
		default:
			return "";
	}
};

export const parseScalar = (
	type: ScalarType,
	raw: string,
): string | number | boolean => {
	switch (type) {
		case "number":
			return Number(raw);
		case "boolean":
			return raw === "true";
		default:
			return raw;
	}
};

const isScalarType = (t: unknown): t is ScalarType =>
	t === "string" || t === "number" || t === "boolean";

const isValidNumber = (raw: string) =>
	raw.trim() !== "" && Number.isFinite(Number(raw));

/** Parses an object entry's stored value; returns null when malformed. */
export const parseSubFields = (raw: string): SubField[] | null => {
	try {
		const parsed: unknown = JSON.parse(raw);
		if (!Array.isArray(parsed)) return null;

		const valid = parsed.every(
			(f) =>
				typeof f === "object" &&
				f !== null &&
				typeof f.key === "string" &&
				typeof f.value === "string" &&
				isScalarType(f.type),
		);

		return valid ? (parsed as SubField[]) : null;
	} catch {
		return null;
	}
};

export const isFieldInput = (f: unknown): f is FieldInput => {
	if (typeof f !== "object" || f === null) return false;
	const o = f as Record<string, unknown>;

	return (
		(o.id === undefined || (typeof o.id === "number" && o.id > 0)) &&
		typeof o.label === "string" &&
		typeof o.key === "string" &&
		typeof o.value === "string" &&
		typeof o.enabled === "boolean" &&
		typeof o.secret === "boolean" &&
		VALUE_TYPES.includes(o.type as ValueType)
	);
};

export const validateFields = (fields: FieldInput[]): FieldError[] => {
	const errors: FieldError[] = [];
	const seenKeys = new Set<string>();

	fields.forEach((field, index) => {
		const key = field.key.trim();

		if (!key) {
			errors.push({ index, path: "key", message: "Key is required" });
		} else if (seenKeys.has(key)) {
			errors.push({ index, path: "key", message: "Duplicate key" });
		}
		seenKeys.add(key);

		if (!VALUE_TYPES.includes(field.type)) {
			errors.push({ index, path: "value", message: "Unknown type" });
			return;
		}

		if (field.type === "number" && !isValidNumber(field.value)) {
			errors.push({ index, path: "value", message: "Must be a number" });
		}

		if (field.type === "object") {
			const subFields = parseSubFields(field.value);
			if (!subFields) {
				errors.push({ index, path: "value", message: "Invalid object" });
				return;
			}

			const seenSubKeys = new Set<string>();
			subFields.forEach((sub, subIndex) => {
				const subKey = sub.key.trim();

				if (!subKey) {
					errors.push({
						index,
						subIndex,
						path: "key",
						message: "Key is required",
					});
				} else if (seenSubKeys.has(subKey)) {
					errors.push({
						index,
						subIndex,
						path: "key",
						message: "Duplicate key",
					});
				}
				seenSubKeys.add(subKey);

				if (sub.type === "number" && !isValidNumber(sub.value)) {
					errors.push({
						index,
						subIndex,
						path: "value",
						message: "Must be a number",
					});
				}
			});
		}
	});

	return errors;
};

type ConfigRow = Pick<FieldInput, "key" | "type" | "value"> & {
	enabled: boolean | null;
};

/** The flat key → value map devices read from `GET /api/kv/:projectId`. */
export const toDeviceConfig = (rows: ConfigRow[]): Record<string, unknown> => {
	const config: Record<string, unknown> = {};

	for (const row of rows) {
		if (!row.enabled) continue;

		if (row.type === "object") {
			const obj: Record<string, unknown> = {};
			for (const sub of parseSubFields(row.value) ?? []) {
				obj[sub.key] = parseScalar(sub.type, sub.value);
			}
			config[row.key] = obj;
		} else {
			config[row.key] = parseScalar(row.type, row.value);
		}
	}

	return config;
};
