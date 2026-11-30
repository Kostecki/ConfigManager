import {
	ActionIcon,
	Box,
	Button,
	ColorSwatch,
	Flex,
	Group,
	NumberInput,
	PasswordInput,
	Select,
	Stack,
	Switch,
	Text,
	TextInput,
	Tooltip,
} from "@mantine/core";
import { useForm } from "@mantine/form";
import { notifications } from "@mantine/notifications";
import {
	IconLock,
	IconLockOpen,
	IconPlus,
	IconRestore,
	IconX,
} from "@tabler/icons-react";
import { useEffect, useState } from "react";
import { useRevalidator } from "react-router";

import type {
	SelectKeyValuePairs,
	SelectProjectsFull,
} from "~/database/schema.types";
import {
	defaultValue,
	type FieldError,
	type FieldInput,
	parseSubFields,
	type ScalarType,
	type SubField,
	type ValueType,
	validateFields,
} from "~/utils/config-values";

type InputProps = {
	project: SelectProjectsFull;
};

type FormSubField = SubField & { uid: string };

type FormField = {
	uid: string;
	id?: number;
	label: string;
	key: string;
	type: ValueType;
	/** Scalar value; unused for `object`, whose value lives in `children`. */
	value: string;
	secret: boolean;
	enabled: boolean;
	markedForDeletion: boolean;
	children: FormSubField[];
};

const TYPE_OPTIONS: { value: ValueType; label: string }[] = [
	{ value: "string", label: "Text" },
	{ value: "number", label: "Number" },
	{ value: "boolean", label: "Boolean" },
	{ value: "object", label: "Object" },
];
const SCALAR_TYPE_OPTIONS = TYPE_OPTIONS.filter((o) => o.value !== "object");

const LABEL_OFFSET = 22;

/** #rgb, #rgba, #rrggbb or #rrggbbaa */
const HEX_COLOR = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

// React keys for form rows; only need to be unique within the page.
// Not crypto.randomUUID(): browsers only provide it on HTTPS or localhost.
let nextUid = 0;
const uid = () => `field-${++nextUid}`;

const toFormField = (kv: SelectKeyValuePairs): FormField => ({
	uid: uid(),
	id: kv.id,
	label: kv.label,
	key: kv.key,
	type: kv.type,
	value: kv.type === "object" ? "" : kv.value,
	secret: kv.secret,
	enabled: kv.enabled ?? false,
	markedForDeletion: false,
	children:
		kv.type === "object"
			? (parseSubFields(kv.value) ?? []).map((sub) => ({ ...sub, uid: uid() }))
			: [],
});

const toFieldInput = (f: FormField): FieldInput => ({
	id: f.id,
	label: f.label,
	key: f.key,
	type: f.type,
	value:
		f.type === "object"
			? JSON.stringify(
					f.children.map(({ key, type, value }) => ({ key, type, value })),
				)
			: f.value,
	enabled: f.enabled,
	secret: f.type === "string" && f.secret,
});

type ScalarInputProps = {
	type: ScalarType;
	value: string;
	secret?: boolean;
	label?: string;
	placeholder?: string;
	disabled: boolean;
	error?: React.ReactNode;
	onChange: (value: string) => void;
};

function ScalarInput({
	type,
	value,
	secret,
	label,
	placeholder = "Value",
	disabled,
	error,
	onChange,
}: ScalarInputProps) {
	if (type === "number") {
		return (
			<NumberInput
				label={label}
				placeholder={placeholder}
				disabled={disabled}
				error={error}
				value={value}
				onChange={(v) => onChange(String(v))}
				style={{ flex: 1 }}
			/>
		);
	}

	if (type === "boolean") {
		return (
			<Stack gap={4} style={{ flex: 1 }}>
				{label && (
					<Text size="sm" fw={500}>
						{label}
					</Text>
				)}
				<Flex h={36} align="center">
					<Switch
						disabled={disabled}
						checked={value === "true"}
						onChange={(e) => onChange(String(e.currentTarget.checked))}
						label={value === "true" ? "true" : "false"}
					/>
				</Flex>
			</Stack>
		);
	}

	const Input = secret ? PasswordInput : TextInput;
	// A small preview when the value is a hex color; never for secrets, which are hidden
	const color = !secret && HEX_COLOR.test(value.trim()) ? value.trim() : null;
	return (
		<Input
			label={label}
			placeholder={placeholder}
			disabled={disabled}
			error={error}
			value={value}
			onChange={(e) => onChange(e.currentTarget.value)}
			rightSection={
				color && (
					<ColorSwatch
						color={color}
						size={14}
						aria-label={`Color ${color}`}
					/>
				)
			}
			rightSectionPointerEvents="none"
			style={{ flex: 1 }}
		/>
	);
}

export default function KeyValuesForm({ project }: InputProps) {
	const [loading, setLoading] = useState(false);
	const { revalidate } = useRevalidator();

	const { keyValuePairs } = project;

	const form = useForm<{ fields: FormField[] }>({
		initialValues: { fields: keyValuePairs.map(toFormField) },
	});

	/** Replaces the form's contents with saved rows; they become the clean state. */
	const loadRows = (rows: SelectKeyValuePairs[]) => {
		const values = { fields: rows.map(toFormField) };
		form.setValues(values);
		form.setInitialValues(values);
		form.resetDirty(values);
	};

	// Pick up refreshed data (refresh button, revalidation after a save), but
	// never throw away unsaved edits
	// biome-ignore lint/correctness/useExhaustiveDependencies: run only when the data changes; form and loadRows are new every render
	useEffect(() => {
		if (!form.isDirty()) loadRows(keyValuePairs);
	}, [keyValuePairs]);

	const addField = () => {
		form.insertListItem("fields", {
			uid: uid(),
			label: "",
			key: "",
			type: "string",
			value: "",
			secret: false,
			enabled: true,
			markedForDeletion: false,
			children: [],
		} satisfies FormField);
	};

	const removeField = (index: number) => {
		if (form.values.fields[index].id) {
			form.setFieldValue(`fields.${index}.markedForDeletion`, true);
		} else {
			form.removeListItem("fields", index);
		}
	};

	const changeType = (index: number, type: ValueType) => {
		const field = form.values.fields[index];
		form.setFieldValue(`fields.${index}`, {
			...field,
			type,
			value: type === "object" ? "" : defaultValue(type),
			secret: type === "string" && field.secret,
			children: [],
		});
	};

	const addSubField = (index: number) => {
		form.insertListItem(`fields.${index}.children`, {
			uid: uid(),
			key: "",
			type: "string",
			value: "",
		} satisfies FormSubField);
	};

	const changeSubType = (index: number, subIndex: number, type: ScalarType) => {
		const path = `fields.${index}.children.${subIndex}`;
		const sub = form.values.fields[index].children[subIndex];
		form.setFieldValue(path, { ...sub, type, value: defaultValue(type) });
	};

	const showErrors = (errors: FieldError[], formIndices: number[]) => {
		const formErrors: Record<string, string> = {};
		for (const e of errors) {
			const base = `fields.${formIndices[e.index]}`;
			const path =
				e.subIndex === undefined
					? `${base}.${e.path}`
					: `${base}.children.${e.subIndex}.${e.path}`;
			formErrors[path] = e.message;
		}
		form.setErrors(formErrors);
	};

	const handleSubmit = async () => {
		const formIndices: number[] = [];
		const payload: FieldInput[] = [];
		form.values.fields.forEach((f, i) => {
			if (f.markedForDeletion) return;
			formIndices.push(i);
			payload.push(toFieldInput(f));
		});

		const errors = validateFields(payload);
		if (errors.length > 0) {
			showErrors(errors, formIndices);
			return;
		}

		setLoading(true);
		try {
			const res = await fetch(`/api/projects/${project.id}/config`, {
				method: "PUT",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ fields: payload }),
			});
			const result = await res.json();

			if (!res.ok || result.status !== "success") {
				if (result.errors) showErrors(result.errors, formIndices);
				throw new Error(result.message ?? "Failed to save config");
			}

			loadRows(result.rows as SelectKeyValuePairs[]);
			revalidate();

			notifications.show({
				message: "Changes saved successfully!",
				color: "green",
			});
		} catch (error) {
			console.error("Error saving changes:", error);
			notifications.show({ message: "Error saving changes.", color: "red" });
		} finally {
			setLoading(false);
		}
	};

	const rows = form.values.fields.map((field, index) => {
		const isFirstField = index === 0;
		const isMarked = field.markedForDeletion;
		const path = `fields.${index}`;
		const offset = isFirstField ? LABEL_OFFSET : 0;

		return (
			<Box key={field.uid} mt="xs">
				<Group
					gap="sm"
					align="flex-start"
					justify="space-between"
					wrap="nowrap"
				>
					<Box pt={offset + 8}>
						<Switch
							disabled={isMarked}
							{...form.getInputProps(`${path}.enabled`, { type: "checkbox" })}
						/>
					</Box>

					<Flex gap="sm" style={{ flex: 1 }} align="flex-start">
						<TextInput
							label={isFirstField ? "Label" : undefined}
							placeholder="Label"
							disabled={isMarked}
							{...form.getInputProps(`${path}.label`)}
							style={{ flex: 1 }}
						/>
						<TextInput
							label={isFirstField ? "Key" : undefined}
							placeholder="Key"
							disabled={isMarked}
							{...form.getInputProps(`${path}.key`)}
							style={{ flex: 1 }}
						/>
						<Select
							label={isFirstField ? "Type" : undefined}
							data={TYPE_OPTIONS}
							value={field.type}
							onChange={(v) => v && changeType(index, v as ValueType)}
							allowDeselect={false}
							disabled={isMarked}
							w={110}
						/>
						{field.type === "object" ? (
							<Stack gap={4} style={{ flex: 1 }}>
								{isFirstField && (
									<Text size="sm" fw={500}>
										Value
									</Text>
								)}
								<Flex h={36} align="center">
									<Text size="sm" c="dimmed">
										{field.children.length}{" "}
										{field.children.length === 1 ? "field" : "fields"}
									</Text>
								</Flex>
							</Stack>
						) : (
							<ScalarInput
								type={field.type}
								value={field.value}
								secret={field.secret}
								label={isFirstField ? "Value" : undefined}
								disabled={isMarked}
								error={form.errors[`${path}.value`]}
								onChange={(v) => form.setFieldValue(`${path}.value`, v)}
							/>
						)}
					</Flex>

					<Box pt={offset + 5} w={28}>
						{field.type === "string" && (
							<Tooltip
								label={field.secret ? "Secret: value hidden" : "Mark as secret"}
							>
								<ActionIcon
									variant="subtle"
									color="black"
									disabled={isMarked}
									onClick={() =>
										form.setFieldValue(`${path}.secret`, !field.secret)
									}
									aria-label="Toggle secret"
								>
									{field.secret ? (
										<IconLock size={18} />
									) : (
										<IconLockOpen size={18} />
									)}
								</ActionIcon>
							</Tooltip>
						)}
					</Box>

					<Box pt={offset + 5}>
						<ActionIcon
							variant="subtle"
							color="black"
							onClick={() =>
								isMarked
									? form.setFieldValue(`${path}.markedForDeletion`, false)
									: removeField(index)
							}
							aria-label={isMarked ? "Restore field" : "Remove field"}
						>
							{isMarked ? <IconRestore size={18} /> : <IconX size={18} />}
						</ActionIcon>
					</Box>
				</Group>

				{field.type === "object" && (
					<Stack
						gap="xs"
						mt="xs"
						ml={52}
						mr={80}
						pl="sm"
						style={{ borderLeft: "2px solid var(--mantine-color-gray-3)" }}
					>
						{field.children.map((sub, subIndex) => {
							const subPath = `${path}.children.${subIndex}`;
							return (
								<Group key={sub.uid} gap="sm" wrap="nowrap" align="flex-start">
									<TextInput
										placeholder="Key"
										disabled={isMarked}
										{...form.getInputProps(`${subPath}.key`)}
										style={{ flex: 1 }}
									/>
									<Select
										data={SCALAR_TYPE_OPTIONS}
										value={sub.type}
										onChange={(v) =>
											v && changeSubType(index, subIndex, v as ScalarType)
										}
										allowDeselect={false}
										disabled={isMarked}
										w={110}
									/>
									<ScalarInput
										type={sub.type}
										value={sub.value}
										disabled={isMarked}
										error={form.errors[`${subPath}.value`]}
										onChange={(v) => form.setFieldValue(`${subPath}.value`, v)}
									/>
									<Box pt={5}>
										<ActionIcon
											variant="subtle"
											color="black"
											disabled={isMarked}
											onClick={() =>
												form.removeListItem(`${path}.children`, subIndex)
											}
											aria-label="Remove sub-field"
										>
											<IconX size={16} />
										</ActionIcon>
									</Box>
								</Group>
							);
						})}

						<Box>
							<Button
								size="compact-xs"
								variant="subtle"
								leftSection={<IconPlus size={14} />}
								disabled={isMarked}
								onClick={() => addSubField(index)}
							>
								Add field to {field.key || "object"}
							</Button>
						</Box>
						{form.errors[`${path}.value`] && (
							<Text size="xs" c="red">
								{form.errors[`${path}.value`]}
							</Text>
						)}
					</Stack>
				)}
			</Box>
		);
	});

	return (
		<form onSubmit={form.onSubmit(handleSubmit)}>
			{rows}

			<Flex justify="center" mt="xl" mb="sm">
				<Button
					size="xs"
					variant="outline"
					leftSection={<IconPlus size={17} />}
					onClick={addField}
				>
					ADD FIELD
				</Button>
			</Flex>

			<Flex justify="flex-end">
				<Button type="submit" size="xs" loading={loading}>
					SAVE CONFIG
				</Button>
			</Flex>
		</form>
	);
}
