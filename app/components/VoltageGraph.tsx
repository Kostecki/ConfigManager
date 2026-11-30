import { LineChart } from "@mantine/charts";
import { Center, Loader, Text } from "@mantine/core";
import { useEffect } from "react";
import { useFetcher } from "react-router";

import type { SelectProjectsFull } from "~/database/schema.types";
import type { loader as voltagesLoader } from "~/routes/api/voltages/index";
import dayjs from "~/utils/dayjs";

type InputProps = {
	project: SelectProjectsFull;
};

function roundTo(num: number, decimals = 3) {
	const factor = 10 ** decimals;
	return Math.round(num * factor) / factor;
}

const defaultLowVoltageThreshold = "3.2";

export default function VoltageGraph({ project }: InputProps) {
	const fetcher = useFetcher<typeof voltagesLoader>();
	const { load } = fetcher;

	useEffect(() => {
		load(`/api/voltages/${project.id}`);
	}, [load, project.id]);

	if (!Array.isArray(fetcher.data)) {
		return (
			<Center h={400} my="lg">
				{fetcher.data === undefined ? (
					<Loader />
				) : (
					<Text c="dimmed">Couldn't load voltage readings.</Text>
				)}
			</Center>
		);
	}

	const voltages = fetcher.data;
	if (voltages.length === 0) {
		return (
			<Center h={400} my="lg">
				<Text c="dimmed">No voltage readings yet.</Text>
			</Center>
		);
	}

	const lowVoltageThreshold = Number.parseFloat(
		project.keyValuePairs.find((kv) => kv.key === "low-voltage-threshold")
			?.value || defaultLowVoltageThreshold,
	);

	const latestReading = voltages[voltages.length - 1];

	const downsampledVoltages = voltages
		.filter((_, i) => i % 10 === 0)
		.concat(latestReading)
		.reduce(
			(acc, curr) => {
				if (!acc.some((v) => v.id === curr.id)) {
					acc.push(curr);
				}
				return acc;
			},
			[] as typeof voltages,
		)
		.map((v) => ({
			...v,
			reading: v.reading.toFixed(3),
			createdAt: dayjs.utc(v.createdAt).local().format("YYYY-MM-DD HH:mm:ss"),
		}));

	const readings = downsampledVoltages.map((v) => Number(v.reading));
	const maxReading = Math.max(...readings);
	const yDomain = [lowVoltageThreshold, roundTo(maxReading + 0.1)];

	return (
		<LineChart
			h={400}
			w="100%"
			data={downsampledVoltages}
			dataKey="createdAt"
			series={[{ name: "reading", label: "Voltage", color: "indigo.6" }]}
			yAxisProps={{ domain: yDomain }}
			withXAxis={false}
			withDots={false}
			strokeWidth={2.5}
			type="gradient"
			referenceLines={[
				{
					y: lowVoltageThreshold,
					label: "Low Voltage Threshold",
					color: "red.6",
				},
			]}
			unit=" V"
			my="lg"
		/>
	);
}
