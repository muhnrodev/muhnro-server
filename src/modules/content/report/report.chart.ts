import { BadRequestException } from '@nestjs/common';
import { TipTapNode, walk } from '../content.util';

export const CHART_ROLES = [
  'label',
  'x',
  'y',
  'series',
  'tooltip',
  'none',
] as const;

export type ChartRole = (typeof CHART_ROLES)[number];

export type ChartValue = string | number | null;

export type ChartColumn = {
  key: string;
  label: string;
  role: ChartRole;
  unit?: string;
};

export type ChartRow = Record<string, ChartValue>;

type RoleRule = {
  type: 'text' | 'number';
  min: number;
  max: number;
  allowEmpty?: boolean;
};

type ChartDefinition = {
  label: string;
  roles: Partial<Record<ChartRole, RoleRule>>;
};

export const CHART_KINDS: Record<string, ChartDefinition> = {
  scatter: {
    label: 'Scatter',
    roles: {
      label: { type: 'text', min: 0, max: 1, allowEmpty: true },
      x: { type: 'number', min: 1, max: 1 },
      y: { type: 'number', min: 1, max: 1 },
      series: { type: 'text', min: 0, max: 1 },
    },
  },
  line: {
    label: 'Line',
    roles: {
      x: { type: 'text', min: 1, max: 1 },
      y: { type: 'number', min: 1, max: 6, allowEmpty: true },
    },
  },
  bar: {
    label: 'Bar',
    roles: {
      x: { type: 'text', min: 1, max: 1 },
      y: { type: 'number', min: 1, max: 4, allowEmpty: true },
    },
  },
};

export const MAX_CHART_COLUMNS = 12;
export const MAX_CHART_ROWS = 1000;

const ROLE_NAMES: Record<ChartRole, string> = {
  label: 'point name',
  x: 'X axis',
  y: 'Y axis',
  series: 'color by',
  tooltip: 'show on hover',
  none: 'not used',
};

export type ChartInput = {
  key: string;
  kind: string;
  title: string;
  columns: ChartColumn[];
  rows: Record<string, unknown>[];
};

const isEmpty = (value: unknown) =>
  value === undefined ||
  value === null ||
  (typeof value === 'string' && !value.trim());

const checkColumns = (chart: ChartInput, definition: ChartDefinition) => {
  const keys = chart.columns.map((column) => column.key);
  if (new Set(keys).size !== keys.length) {
    throw new BadRequestException(
      `“${chart.title}” has two columns with the same key`,
    );
  }

  for (const role of CHART_ROLES) {
    if (role === 'none' || role === 'tooltip') continue;
    const count = chart.columns.filter((column) => column.role === role).length;
    const rule = definition.roles[role];
    if (!rule) {
      if (count) {
        throw new BadRequestException(
          `“${chart.title}”: a ${definition.label.toLowerCase()} chart doesn’t use “${ROLE_NAMES[role]}”`,
        );
      }
      continue;
    }
    if (count < rule.min) {
      throw new BadRequestException(
        `“${chart.title}”: choose a column for “${ROLE_NAMES[role]}”`,
      );
    }
    if (count > rule.max) {
      throw new BadRequestException(
        `“${chart.title}”: “${ROLE_NAMES[role]}” takes at most ${rule.max} column(s)`,
      );
    }
  }
};

const cell = (
  chart: ChartInput,
  column: ChartColumn,
  value: unknown,
  rowNumber: number,
  rule?: RoleRule,
): ChartValue => {
  const where = `“${chart.title}”, row ${rowNumber}: ${column.label}`;
  if (isEmpty(value)) {
    if (rule && !rule.allowEmpty) {
      throw new BadRequestException(`${where} is empty`);
    }
    return null;
  }
  if (rule?.type === 'number') {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      throw new BadRequestException(`${where} must be a number`);
    }
    return value;
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return rule ? String(value) : value;
  }
  if (typeof value === 'string') return value.trim();
  throw new BadRequestException(`${where} must be text or a number`);
};

export const cleanChart = (chart: ChartInput) => {
  const definition = Object.hasOwn(CHART_KINDS, chart.kind)
    ? CHART_KINDS[chart.kind]
    : undefined;
  if (!definition) {
    throw new BadRequestException(
      `Chart type must be one of ${Object.keys(CHART_KINDS).join(', ')}`,
    );
  }
  checkColumns(chart, definition);

  const columns = chart.columns.map((column) => ({
    key: column.key,
    label: column.label.trim(),
    role: column.role,
    ...(column.unit?.trim() ? { unit: column.unit.trim() } : {}),
  }));

  const rows = chart.rows.map((row, index) =>
    Object.fromEntries(
      columns.map((column) => [
        column.key,
        cell(
          chart,
          column,
          row[column.key],
          index + 1,
          definition.roles[column.role],
        ),
      ]),
    ),
  );

  return { columns, rows };
};

export const publicChart = <T extends { columns: unknown; rows: unknown }>(
  chart: T,
) => {
  const columns = (chart.columns as ChartColumn[]).filter(
    (column) => column.role !== 'none',
  );
  const rows = (chart.rows as ChartRow[]).map((row) =>
    Object.fromEntries(columns.map(({ key }) => [key, row[key] ?? null])),
  );
  return { ...chart, columns, rows };
};

export const bodyChartKeys = (doc: TipTapNode) => {
  const keys = new Set<string>();
  walk(doc, (node) => {
    if (node.type === 'chart' && typeof node.attrs?.key === 'string') {
      keys.add(node.attrs.key);
    }
  });
  return keys;
};

export const withChartData = (
  node: TipTapNode,
  charts: Map<string, unknown>,
): TipTapNode => {
  const content = node.content?.map((child) => withChartData(child, charts));
  const chart =
    node.type === 'chart' && typeof node.attrs?.key === 'string'
      ? charts.get(node.attrs.key)
      : undefined;
  return {
    ...node,
    ...(content && { content }),
    ...(chart !== undefined && { attrs: { ...node.attrs, chart } }),
  };
};
