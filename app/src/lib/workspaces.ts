import type { Component } from 'svelte';
import type { SvelteHTMLElements } from 'svelte/elements';
import BookOpen from '~icons/flowbite/book-open-outline';
import Book from '~icons/flowbite/book-outline';
import UsersGroup from '~icons/flowbite/users-group-outline';
import Tag from '~icons/flowbite/tag-outline';
import ChartBar from '~icons/knotdots/chart-bar';
import ChartLine from '~icons/knotdots/chart-line';
import ChartMixed from '~icons/knotdots/chart-mixed';
import Chapter from '~icons/knotdots/chapter';
import Clipboard from '~icons/knotdots/clipboard-simple';
import ClipboardCheck from '~icons/knotdots/clipboard-check';
import Compass from '~icons/knotdots/compass';
import Gavel from '~icons/knotdots/gavel';
import Goal from '~icons/knotdots/goal';
import Help from '~icons/flowbite/question-circle-outline';
import LandingPage from '~icons/knotdots/landing-page';
import Objects from '~icons/knotdots/objects';
import Program from '~icons/knotdots/program';
import Resources from '~icons/knotdots/resources_v2';
import RuleDatabase from '~icons/knotdots/rule-database';
import Template from '~icons/knotdots/template';
import {
	type AnyPayload,
	type Container,
	containerOfType,
	isOrganizationContainer,
	type OrganizationalUnitPayload,
	type OrganizationPayload,
	type OrganizationWorkspaceKey,
	payloadTypes
} from '$lib/models';
import type { FeatureDecisions } from '$lib/features';
import type { MongoAbility } from '@casl/ability';

export type WorkspaceModuleKey =
	| 'goal_setting'
	| 'implementation_planning'
	| 'impact_measurement'
	| 'resource_planning'
	| 'knowledge_transfer'
	| 'rules'
	| 'organizing';

export interface WorkspaceModule {
	key: WorkspaceModuleKey;
	colorClass: string;
}

export const workspaceModules: WorkspaceModule[] = [
	{
		key: 'goal_setting',
		colorClass: 'module-goal-setting'
	},
	{
		key: 'implementation_planning',
		colorClass: 'module-implementation-planning'
	},
	{
		key: 'impact_measurement',
		colorClass: 'module-impact-measurement'
	},
	{
		key: 'resource_planning',
		colorClass: 'module-resource-planning'
	},
	{
		key: 'knowledge_transfer',
		colorClass: 'module-knowledge-transfer'
	},
	{
		key: 'rules',
		colorClass: 'module-rules'
	},
	{
		key: 'organizing',
		colorClass: 'module-organizing'
	}
];

export type WorkspaceViewKey = 'catalog' | 'level' | 'status' | 'table' | 'monitoring';

/**
 * Whom the workspaces belong to and who looks at them.
 */
export interface WorkspaceContext {
	organization: Container<OrganizationPayload>;
	/**
	 * The organization or organizational unit whose workspaces are meant.
	 */
	owner: Container<AnyPayload>;
	ability: MongoAbility;
	features: FeatureDecisions;
}

export interface WorkspaceDefinition {
	key: string;
	icon: Component<SvelteHTMLElements['svg']>;
	module: WorkspaceModuleKey;
	/** Map view → URL path (without context segment). The `default` view is the entry view. */
	views: Partial<Record<WorkspaceViewKey, string>> & { default: string };
	/**
	 * Whether the workspace can be shown in the given context at all, whatever
	 * the owner chose, e.g. whether its feature flag is on. Unless declared
	 * otherwise, it can, see defineWorkspaces.
	 */
	isAvailable: (context: WorkspaceContext) => boolean;
	/**
	 * Shown whatever the owner chose, if it is available.
	 */
	fixed?: boolean;
}

export const strategyProgramTypes = [
	'program_type.strategy',
	'program_type.mobility',
	'program_type.sustainability',
	'program_type.smart_city',
	'program_type.isek',
	'program_type.agenda'
] as const;

/**
 * A workspace as declared below: available unless it says otherwise. Its key
 * is listed in models.ts, where the schemas of its owners refer to it.
 */
type WorkspaceDeclaration = Omit<WorkspaceDefinition, 'key' | 'isAvailable'> &
	Partial<Pick<WorkspaceDefinition, 'isAvailable'>>;

/**
 * Returns the declared workspaces, in the order of their declaration.
 */
function defineWorkspaces(
	declarations: Record<string, WorkspaceDeclaration>
): WorkspaceDefinition[] {
	return Object.entries(declarations).map(([key, declaration]) => ({
		isAvailable: () => true,
		key,
		...declaration
	}));
}

export const workspaces = defineWorkspaces({
	// Goal setting
	strategies: {
		icon: Compass,
		module: 'goal_setting',
		views: {
			default: '/strategies/catalog',
			catalog: '/strategies/catalog',
			level: '/strategies/level',
			status: '/strategies/status',
			table: '/strategies/table'
		}
	},
	goals: {
		icon: Goal,
		module: 'goal_setting',
		views: {
			default: '/goals/level',
			catalog: '/goals/catalog',
			level: '/goals/level',
			status: '/goals/status',
			table: '/goals/table'
		}
	},
	'federal-levels': {
		icon: Program,
		module: 'goal_setting',
		views: {
			default: '/programs/level',
			level: '/programs/level'
		}
	},
	// Implementation planning
	measures: {
		icon: Clipboard,
		module: 'implementation_planning',
		views: {
			default: '/measures/status',
			catalog: '/measures/catalog',
			status: '/measures/status',
			table: '/measures/table'
		}
	},
	monitoring: {
		icon: ChartBar,
		module: 'implementation_planning',
		views: {
			default: '/monitoring',
			monitoring: '/monitoring'
		}
	},
	tasks: {
		icon: ClipboardCheck,
		module: 'implementation_planning',
		views: {
			default: '/tasks/status',
			catalog: '/tasks/catalog',
			status: '/tasks/status',
			table: '/tasks/table'
		},
		// the default organization has no tasks of its own
		isAvailable: ({ owner }) => !('default' in owner.payload && owner.payload.default)
	},
	// Impact measurement
	indicators: {
		icon: ChartLine,
		module: 'impact_measurement',
		views: {
			default: '/indicators/catalog',
			catalog: '/indicators/catalog',
			table: '/indicators/table'
		}
	},
	reports: {
		icon: Chapter,
		module: 'impact_measurement',
		views: {
			default: '/reports/catalog',
			catalog: '/reports/catalog'
		}
	},
	'objectives-and-effects': {
		icon: ChartMixed,
		module: 'impact_measurement',
		views: {
			default: '/objectives-and-effects',
			level: '/objectives-and-effects'
		}
	},
	// Resource planning
	resources: {
		icon: Resources,
		module: 'resource_planning',
		views: {
			default: '/resources/catalog',
			catalog: '/resources/catalog',
			table: '/resources/table'
		},
		isAvailable: ({ features }) => features.useResourceWorkspace()
	},
	// Knowledge transfer
	help: {
		icon: Help,
		module: 'knowledge_transfer',
		views: {
			default: '/help/catalog',
			catalog: '/help/catalog'
		},
		// help sections belong to the default organization
		isAvailable: ({ organization, owner, ability }) =>
			isOrganizationContainer(owner) &&
			owner.payload.default &&
			ability.can('create', containerOfType(payloadTypes.enum.help, organization))
	},
	guides: {
		icon: Book,
		module: 'knowledge_transfer',
		views: {
			default: '/guides/catalog',
			catalog: '/guides/catalog',
			table: '/guides/table'
		}
	},
	knowledge: {
		icon: BookOpen,
		module: 'knowledge_transfer',
		views: {
			default: '/knowledge/catalog',
			catalog: '/knowledge/catalog',
			level: '/knowledge/level',
			table: '/knowledge/table'
		}
	},
	// Rules
	'set-of-rules': {
		icon: Gavel,
		module: 'rules',
		views: {
			default: '/set-of-rules/catalog',
			catalog: '/set-of-rules/catalog',
			status: '/set-of-rules/status',
			table: '/set-of-rules/table'
		}
	},
	rules: {
		icon: RuleDatabase,
		module: 'rules',
		views: {
			default: '/rules/catalog',
			catalog: '/rules/catalog'
		}
	},
	// Organizing
	pages: {
		icon: LandingPage,
		module: 'organizing',
		views: {
			default: '/pages/catalog',
			catalog: '/pages/catalog'
		}
	},
	templates: {
		icon: Template,
		module: 'organizing',
		views: {
			default: '/templates',
			catalog: '/templates'
		}
	},
	categories: {
		icon: Tag,
		module: 'organizing',
		views: {
			default: '/categories',
			level: '/categories'
		},
		isAvailable: ({ owner, ability }) =>
			ability.can('create', containerOfType(payloadTypes.enum.category, owner))
	},
	overview: {
		icon: Objects,
		module: 'organizing',
		views: {
			default: '/all/catalog',
			catalog: '/all/catalog',
			table: '/all/table'
		}
	},
	users: {
		icon: UsersGroup,
		module: 'organizing',
		views: {
			default: '/user-management'
		},
		isAvailable: ({ owner, ability }) => ability.can('manage-users', owner),
		fixed: true
	}
} satisfies Record<OrganizationWorkspaceKey, WorkspaceDeclaration>);

export const workspaceByKey: Record<string, WorkspaceDefinition> = Object.fromEntries(
	workspaces.map((w) => [w.key, w])
);

interface VisibilityContext {
	organization: Container<OrganizationPayload>;
	organizationalUnit?: Container<OrganizationalUnitPayload> | null;
	features: FeatureDecisions;
	ability: MongoAbility;
}

/**
 * Returns the workspaces that should be shown for the given organization context.
 *
 * Visibility rules:
 * - Workspaces that are not available in the context, e.g. because their
 *   feature flag is off, are hidden, see `isAvailable`.
 * - When the organizational unit has a non-empty `visibleWorkspaces`, it takes
 *   precedence over the organization's setting (suborg admins can override).
 * - Otherwise the organization's `visibleWorkspaces` applies; when also empty,
 *   all remaining workspaces are visible (default without explicit choice).
 * - When `visibleWorkspaces` is populated, only the listed workspace keys and
 *   the `fixed` workspaces are visible.
 */
export function getVisibleWorkspaces(ctx: VisibilityContext): WorkspaceDefinition[] {
	const { organization, organizationalUnit, features, ability } = ctx;
	const owner = organizationalUnit ?? organization;
	const orgUnitExplicit = organizationalUnit?.payload.visibleWorkspaces ?? [];
	const explicit =
		orgUnitExplicit.length > 0 ? orgUnitExplicit : (organization.payload.visibleWorkspaces ?? []);
	const explicitSet = new Set(explicit);

	return workspaces.filter((workspace) => {
		if (!workspace.isAvailable({ organization, owner, ability, features })) {
			return false;
		}
		if (workspace.fixed || explicitSet.size === 0) {
			return true;
		}
		return explicitSet.has(workspace.key);
	});
}

/**
 * Returns the workspaces grouped by module, preserving module order from
 * `workspaceModules`. Empty modules are omitted.
 */
export function groupWorkspacesByModule(
	visible: WorkspaceDefinition[]
): Array<{ module: WorkspaceModule; workspaces: WorkspaceDefinition[] }> {
	const byModule = new Map<WorkspaceModuleKey, WorkspaceDefinition[]>();
	for (const w of visible) {
		const list = byModule.get(w.module) ?? [];
		list.push(w);
		byModule.set(w.module, list);
	}
	return workspaceModules
		.filter((m) => byModule.has(m.key))
		.map((m) => ({ module: m, workspaces: byModule.get(m.key) ?? [] }));
}

/**
 * Identify the current workspace from a pathname (without org/orgUnit prefix).
 * E.g. `/strategies/catalog` → workspaces['strategies'].
 */
export function workspaceFromPathname(pathnameWithoutContext: string): WorkspaceDefinition | null {
	const segments = pathnameWithoutContext.split('/').filter(Boolean);
	if (segments.length === 0) return null;
	const slug = segments[0];

	// Direct slug match (e.g. /strategies/...)
	const direct = workspaces.find((w) => {
		const defaultPath = w.views.default;
		return defaultPath.split('/')[1] === slug;
	});
	// Prefer exact path match if multiple workspaces share a slug (e.g. measures vs measure-monitoring)
	const exact = workspaces.find((w) =>
		Object.values(w.views).some((path) => path === pathnameWithoutContext)
	);
	return exact ?? direct ?? null;
}
