import type { Component } from 'svelte';
import type { SvelteHTMLElements } from 'svelte/elements';
import BookOpen from '~icons/flowbite/book-open-outline';
import Book from '~icons/flowbite/book-outline';
import Column from '~icons/flowbite/column-outline';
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
import TableRow from '~icons/flowbite/table-row-solid';
import LandingPage from '~icons/knotdots/landing-page';
import Level from '~icons/knotdots/level';
import Objects from '~icons/knotdots/objects';
import Program from '~icons/knotdots/program';
import Resources from '~icons/knotdots/resources_v2';
import RuleDatabase from '~icons/knotdots/rule-database';
import Template from '~icons/knotdots/template';
import {
	type AnyPayload,
	type Container,
	containerOfType,
	type GoalWorkspaceKey,
	isGoalContainer,
	isMeasureContainer,
	isOrganizationalUnitContainer,
	isOrganizationContainer,
	isPageContainer,
	isProgramContainer,
	isSimpleMeasureContainer,
	type MeasureWorkspaceKey,
	type OrganizationalUnitPayload,
	type OrganizationPayload,
	type OrganizationWorkspaceKey,
	payloadTypes,
	type ProgramWorkspaceKey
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
	organizationalUnit?: Container<OrganizationalUnitPayload>;
	/**
	 * The organization, organizational unit, program, measure or goal whose
	 * workspaces are meant, see workspaceOwnerOf.
	 */
	owner: Container<AnyPayload>;
	ability: MongoAbility;
	features: FeatureDecisions;
}

export interface WorkspaceDefinition {
	key: string;
	icon: Component<SvelteHTMLElements['svg']>;
	module: WorkspaceModuleKey;
	/**
	 * Map view → URL path. The path continues the pathname of the owner of the
	 * workspace. The `default` view is the entry view.
	 */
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

// The page of a program, measure or goal is the entry view of its workspace
// "all", so its path is empty. The level board, table and monitoring keep
// their paths below it, although they are workspaces of their own.
const programWorkspaces = defineWorkspaces({
	all: {
		icon: Objects,
		module: 'organizing',
		fixed: true,
		views: {
			default: ''
		}
	},
	templates: {
		icon: Template,
		module: 'organizing',
		views: {
			default: '/templates/catalog',
			catalog: '/templates/catalog'
		},
		isAvailable: ({ features }) => features.useTemplateWorkspaces()
	},
	level: {
		icon: Level,
		module: 'goal_setting',
		views: {
			default: '/all/level'
		}
	},
	table: {
		icon: TableRow,
		module: 'goal_setting',
		views: {
			default: '/all/table'
		}
	},
	measures: {
		icon: Clipboard,
		module: 'implementation_planning',
		views: {
			default: '/measures/status',
			status: '/measures/status'
		}
	},
	monitoring: {
		icon: ChartBar,
		module: 'implementation_planning',
		views: {
			default: '/all/monitoring'
		}
	},
	indicators: {
		icon: ChartLine,
		module: 'impact_measurement',
		views: {
			default: '/indicators/catalog',
			catalog: '/indicators/catalog'
		},
		// shown where the organizational unit or organization shows its own
		isAvailable: ({ organization, organizationalUnit }) =>
			chosenWorkspaces(workspaces, choiceOf(organizationalUnit ?? organization, organization)).some(
				({ key }) => key === 'indicators'
			)
	},
	resources: {
		icon: Resources,
		module: 'resource_planning',
		views: {
			default: '/resources/catalog',
			catalog: '/resources/catalog'
		},
		isAvailable: ({ features }) => features.useResourcePlanning()
	}
} satisfies Record<ProgramWorkspaceKey, WorkspaceDeclaration>);

const measureWorkspaces = defineWorkspaces({
	all: {
		icon: Objects,
		module: 'organizing',
		fixed: true,
		views: {
			default: ''
		}
	},
	templates: {
		icon: Template,
		module: 'organizing',
		views: {
			default: '/templates/catalog',
			catalog: '/templates/catalog'
		},
		isAvailable: ({ features }) => features.useTemplateWorkspaces()
	},
	tasks: {
		icon: ClipboardCheck,
		module: 'implementation_planning',
		views: {
			default: '/tasks/status',
			status: '/tasks/status'
		}
	},
	monitoring: {
		icon: ChartBar,
		module: 'implementation_planning',
		views: {
			default: '/all/monitoring'
		}
	},
	iooi: {
		icon: Column,
		module: 'impact_measurement',
		views: {
			default: '/iooi/board'
		},
		isAvailable: ({ features }) => features.useIOOI()
	}
} satisfies Record<MeasureWorkspaceKey, WorkspaceDeclaration>);

const goalWorkspaces = defineWorkspaces({
	all: {
		icon: Objects,
		module: 'organizing',
		fixed: true,
		views: {
			default: ''
		}
	},
	iooi: {
		icon: Column,
		module: 'impact_measurement',
		views: {
			default: '/iooi/board'
		},
		isAvailable: ({ features }) => features.useIOOI()
	}
} satisfies Record<GoalWorkspaceKey, WorkspaceDeclaration>);

/**
 * Returns whose workspaces a view offers that shows the given container: those
 * of the container itself, except for a page, which offers the workspaces of
 * the organizational unit or organization it is shown in.
 */
export function workspaceOwnerOf(
	container: Container<AnyPayload>,
	context: Container<OrganizationPayload | OrganizationalUnitPayload>
): Container<AnyPayload> {
	return isPageContainer(container) ? context : container;
}

/**
 * Returns the workspaces of the given owner. Containers of other types than
 * organization, organizational unit, program, measure and goal have none.
 */
export function workspacesOf(owner: Container<AnyPayload>): WorkspaceDefinition[] {
	if (isOrganizationContainer(owner) || isOrganizationalUnitContainer(owner)) {
		return workspaces;
	} else if (isProgramContainer(owner)) {
		return programWorkspaces;
	} else if (isMeasureContainer(owner) || isSimpleMeasureContainer(owner)) {
		return measureWorkspaces;
	} else if (isGoalContainer(owner)) {
		return goalWorkspaces;
	}
	return [];
}

function visibleWorkspacesOf(container: Container<AnyPayload>): string[] {
	return 'visibleWorkspaces' in container.payload ? container.payload.visibleWorkspaces : [];
}

/**
 * Returns the choice of visible workspaces of the given owner.
 *
 * A program, measure or goal lists the workspaces it shows, which are none
 * but its page if the list is empty. Its schema holds the default choice.
 *
 * An organizational unit that chose nothing follows its organization, and an
 * organization that chose nothing shows all of its workspaces.
 */
function choiceOf(
	owner: Container<AnyPayload>,
	organization: Container<OrganizationPayload>
): string[] {
	if (!isOrganizationContainer(owner) && !isOrganizationalUnitContainer(owner)) {
		return visibleWorkspacesOf(owner);
	}
	const choice = [owner, organization].map(visibleWorkspacesOf).find((keys) => keys.length > 0);
	return choice ?? workspaces.map(({ key }) => key);
}

/**
 * Returns the given workspaces that the given choice shows, whether they are
 * available or not. A `fixed` workspace is always shown.
 */
function chosenWorkspaces(
	definitions: WorkspaceDefinition[],
	choice: string[]
): WorkspaceDefinition[] {
	return definitions.filter((workspace) => workspace.fixed || choice.includes(workspace.key));
}

/**
 * Returns the workspaces that the owner can show or hide, and whether it shows
 * them. The fixed workspaces are not among them, nor those not available.
 */
export function getConfigurableWorkspaces(
	context: WorkspaceContext
): Array<{ workspace: WorkspaceDefinition; visible: boolean }> {
	const definitions = workspacesOf(context.owner);
	const chosen = chosenWorkspaces(definitions, choiceOf(context.owner, context.organization));

	return definitions
		.filter((workspace) => !workspace.fixed && workspace.isAvailable(context))
		.map((workspace) => ({ workspace, visible: chosen.includes(workspace) }));
}

/**
 * Returns the choice of visible workspaces of the given program, measure or
 * goal with the given workspace shown or hidden.
 */
export function chooseWorkspace(
	container: Container<AnyPayload>,
	key: string,
	visible: boolean
): string[] {
	const choice = visibleWorkspacesOf(container);

	return workspacesOf(container)
		.filter((workspace) => !workspace.fixed)
		.map((workspace) => workspace.key)
		.filter((k) => (k === key ? visible : choice.includes(k)));
}

interface VisibilityContext {
	organization: Container<OrganizationPayload>;
	organizationalUnit?: Container<OrganizationalUnitPayload> | null;
	features: FeatureDecisions;
	ability: MongoAbility;
	/**
	 * The container shown, by default the organizational unit or organization.
	 * Its owner decides on the workspaces, see workspaceOwnerOf.
	 */
	container?: Container<AnyPayload>;
}

/**
 * Returns the workspaces that should be shown for the given context.
 *
 * Visibility rules:
 * - Workspaces that are not available in the context, e.g. because their
 *   feature flag is off, are hidden, see `isAvailable`.
 * - The owner chooses among the others in its `visibleWorkspaces`, see
 *   choiceOf. An organizational unit that chose nothing follows its
 *   organization (suborg admins can override).
 */
export function getVisibleWorkspaces(ctx: VisibilityContext): WorkspaceDefinition[] {
	const { organization, features, ability } = ctx;
	const organizationalUnit = ctx.organizationalUnit ?? undefined;
	const context = organizationalUnit ?? organization;
	const owner = workspaceOwnerOf(ctx.container ?? context, context);

	return chosenWorkspaces(workspacesOf(owner), choiceOf(owner, organization)).filter((workspace) =>
		workspace.isAvailable({ organization, organizationalUnit, owner, ability, features })
	);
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
 * Identify the current workspace among the given ones from a pathname without
 * the pathname of their owner.
 * E.g. `/strategies/catalog` → workspaces['strategies'].
 */
export function workspaceFromPathname(
	pathnameWithoutPrefix: string,
	candidates: WorkspaceDefinition[] = workspaces
): WorkspaceDefinition | null {
	// Prefer exact path match if multiple workspaces share a slug (e.g. measures vs measure-monitoring)
	const exact = candidates.find((w) =>
		Object.values(w.views).some((path) => path === pathnameWithoutPrefix)
	);
	if (exact) return exact;

	const segments = pathnameWithoutPrefix.split('/').filter(Boolean);
	if (segments.length === 0) return null;
	const slug = segments[0];

	// Direct slug match (e.g. /strategies/...)
	const direct = candidates.find((w) => {
		const defaultPath = w.views.default;
		return defaultPath.split('/')[1] === slug;
	});
	return direct ?? null;
}
