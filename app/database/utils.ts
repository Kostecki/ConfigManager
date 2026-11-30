import {
  and,
  asc,
  eq,
  max,
  notInArray,
  type InferInsertModel,
} from "drizzle-orm";

import type { FieldInput } from "~/utils/config-values";

import { db } from "./config.server";
import { keyValuePairs, projects, voltages } from "./schema.server";

import type {
  InsertProjects,
  InsertVoltages,
  SelectProjectsFull,
} from "./schema.types";

export const getProjects = async (): Promise<SelectProjectsFull[]> => {
  try {
    const allProjects = await db.select().from(projects);
    const allKeyValuePairs = await db
      .select()
      .from(keyValuePairs)
      .orderBy(asc(keyValuePairs.id));
    const latestVoltages = await db
      .select({
        projectId: voltages.projectId,
        createdAt: max(voltages.createdAt),
      })
      .from(voltages)
      .groupBy(voltages.projectId);

    return allProjects.map((project) => ({
      ...project,
      keyValuePairs: allKeyValuePairs.filter(
        (kv) => kv.projectId === project.id
      ),
      latestVoltageAt:
        latestVoltages.find((v) => v.projectId === project.id)?.createdAt ??
        null,
    }));
  } catch (error) {
    console.error("Error fetching projects:", error);
    return [];
  }
};

export const createProject = async (project: InsertProjects) => {
  try {
    await db.insert(projects).values(project);

    return {
      status: "success",
      message: "Project created successfully.",
    };
  } catch (error) {
    console.error("Error creating project:", error);

    return {
      status: "error",
      message: "Error creating project.",
    };
  }
};

type ProjectUpdate = Partial<InferInsertModel<typeof projects>> & {
  id: number;
};
export const editProject = async (projectUpdate: ProjectUpdate) => {
  const { id, ...updateData } = projectUpdate;

  try {
    await db.update(projects).set(updateData).where(eq(projects.id, id));

    return {
      status: "success",
      message: "Project updated successfully.",
    };
  } catch (error) {
    console.error("Error updating project:", error);

    return {
      status: "error",
      message: "Error updating project.",
    };
  }
};

export const deleteProject = async (projectId: number) => {
  try {
    await deleteKeyValuePairs(projectId);
    await deleteVoltageReadings(projectId);
    await db.delete(projects).where(eq(projects.id, projectId));

    return {
      status: "success",
      message: "Project deleted successfully.",
    };
  } catch (error) {
    console.error("Error deleting project:", error);

    return {
      status: "error",
      message: "Error deleting project.",
    };
  }
};

export const getKeyValuePairs = async (projectId: number) => {
  try {
    const kvPairs = await db
      .select()
      .from(keyValuePairs)
      .where(eq(keyValuePairs.projectId, projectId))
      .orderBy(asc(keyValuePairs.id));

    return kvPairs;
  } catch (error) {
    console.error("Error fetching key-value pairs:", error);
    return [];
  }
};

export const saveKeyValuePairs = (projectId: number, fields: FieldInput[]) => {
  try {
    const rows = db.transaction((tx) => {
      const keepIds = fields.flatMap((f) => (f.id ? [f.id] : []));

      tx.delete(keyValuePairs)
        .where(
          and(
            eq(keyValuePairs.projectId, projectId),
            notInArray(keyValuePairs.id, keepIds)
          )
        )
        .run();

      for (const { id, ...field } of fields) {
        const data = {
          label: field.label,
          key: field.key.trim(),
          type: field.type,
          value: field.value,
          enabled: field.enabled,
          secret: field.secret,
        };

        const updated = id
          ? tx
              .update(keyValuePairs)
              .set(data)
              .where(
                and(
                  eq(keyValuePairs.id, id),
                  eq(keyValuePairs.projectId, projectId)
                )
              )
              .run().changes
          : 0;

        // New field, or its row is gone (deleted elsewhere / other project)
        if (updated === 0) {
          tx.insert(keyValuePairs)
            .values({ ...data, projectId })
            .run();
        }
      }

      return tx
        .select()
        .from(keyValuePairs)
        .where(eq(keyValuePairs.projectId, projectId))
        .orderBy(asc(keyValuePairs.id))
        .all();
    });

    return {
      status: "success" as const,
      message: "Changes saved successfully.",
      rows,
    };
  } catch (error) {
    console.error("Error saving key-value pairs:", error);
    return {
      status: "error" as const,
      message: "Failed to save key-value pairs.",
    };
  }
};

export const deleteKeyValuePairs = async (projectId: number) => {
  try {
    await db
      .delete(keyValuePairs)
      .where(eq(keyValuePairs.projectId, projectId));

    return {
      status: "success",
      message: "Key-value pairs deleted successfully.",
    };
  } catch (error) {
    console.error("Error deleting key-value pairs:", error);
    return { status: "error", message: "Error deleting key-value pairs." };
  }
};

export const getVoltageReadings = async (projectId: number) => {
  try {
    const voltagesData = await db
      .select()
      .from(voltages)
      .where(eq(voltages.projectId, projectId))
      .orderBy(asc(voltages.createdAt));

    return voltagesData;
  } catch (error) {
    console.error("Error fetching voltage readings:", error);
    return [];
  }
};

export const createVoltageReadings = async (data: InsertVoltages) => {
  try {
    await db.insert(voltages).values(data);

    return {
      status: "success",
      message: "Voltage readings created successfully.",
    };
  } catch (error) {
    console.error("Error creating voltage readings:", error);
    return { status: "error", message: "Error creating voltage readings." };
  }
};

export const deleteVoltageReadings = async (projectId: number) => {
  try {
    await db.delete(voltages).where(eq(voltages.projectId, projectId));

    return {
      status: "success",
      message: "Voltage readings deleted successfully.",
    };
  } catch (error) {
    console.error("Error deleting voltage readings:", error);
    return { status: "error", message: "Error deleting voltage readings." };
  }
};
