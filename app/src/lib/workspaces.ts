import type { Component } from 'svelte';
import type { SvelteHTMLElements } from 'svelte/elements';
import BookOpen from '~icons/flowbite/book-open-outline';
import Book from '~icons/flowbite/book-outline';
import Column from '~icons/flowbite/column-outline';
import UsersGroup from '~icons/flowbite/users-group-outline';
import Tag from '~icons/flowbite/tag-outline';
import ChartBar from '~icons/knotdots/chart-bar';
import ChartLine from '~icons/knotdots/chart-line';
import Chapter from '~icons/knotdots/chapter';
import Clipboard from '~icons/knotdots/clipboard-simple';
import ClipboardCheck from '~icons/knotdots/clipboard-check';
import Compass from '~icons/knotdots/compass';
import Gavel from '~icons/knotdots/gavel';
import Goal from '~icons/knotdots/goal';
import Help from '~icons/flowbite/question-circle-outline';
import LandingPage from '~icons/knotdots/landing-page';
import Level from '~icons/knotdots/level';
import Objects from '~icons/knotdots/objects';
import Program from '~icons/knotdots/program';
import Resources from '~icons/knotdots/resources_v2';
import RuleDatabase from '~icons/knotdots/rule-database';
import Template from '~icons/knotdots/template';
import Users from '~icons/knotdots/users';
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
import type { RouteId } from '$app/types';
import type { FeatureDecisions } from '$lib/features';
import {
	type OrganizationContextRouteId,
	isOrganizationContextRouteId
} from '$lib/organizationURLs';
import type { ContentOverlayRouteId } from '$lib/overlays';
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

/**
 * The route IDs of the views of workspaces: the pages of an organization or
 * organizational unit, and those of a program, measure or goal that the
 * overlay shows.
 */
export type WorkspaceRouteId = OrganizationContextRouteId | ContentOverlayRouteId;

export interface WorkspaceDefinition<R extends WorkspaceRouteId = WorkspaceRouteId> {
	key: string;
	icon: Component<SvelteHTMLElements['svg']>;
	module: WorkspaceModuleKey;
	/**
	 * Map view → route ID of its page. The `default` view is the entry view.
	 */
	views: Partial<Record<WorkspaceViewKey, R>> & { default: R };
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
type WorkspaceDeclaration<R extends WorkspaceRouteId = WorkspaceRouteId> = Omit<
	WorkspaceDefinition<R>,
	'key' | 'isAvailable'
> &
	Partial<Pick<WorkspaceDefinition<R>, 'isAvailable'>>;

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
			default: '/[guid=uuid]/strategies/catalog',
			catalog: '/[guid=uuid]/strategies/catalog',
			level: '/[guid=uuid]/strategies/level',
			status: '/[guid=uuid]/strategies/status',
			table: '/[guid=uuid]/strategies/table'
		}
	},
	goals: {
		icon: Goal,
		module: 'goal_setting',
		views: {
			default: '/[guid=uuid]/goals/level',
			catalog: '/[guid=uuid]/goals/catalog',
			level: '/[guid=uuid]/goals/level',
			status: '/[guid=uuid]/goals/status',
			table: '/[guid=uuid]/goals/table'
		}
	},
	'federal-levels': {
		icon: Program,
		module: 'goal_setting',
		views: {
			default: '/[guid=uuid]/programs/level',
			level: '/[guid=uuid]/programs/level'
		}
	},
	// Implementation planning
	measures: {
		icon: Clipboard,
		module: 'implementation_planning',
		views: {
			default: '/[guid=uuid]/measures/status',
			catalog: '/[guid=uuid]/measures/catalog',
			status: '/[guid=uuid]/measures/status',
			table: '/[guid=uuid]/measures/table'
		}
	},
	monitoring: {
		icon: ChartBar,
		module: 'implementation_planning',
		views: {
			default: '/[guid=uuid]/monitoring',
			monitoring: '/[guid=uuid]/monitoring'
		}
	},
	tasks: {
		icon: ClipboardCheck,
		module: 'implementation_planning',
		views: {
			default: '/[guid=uuid]/tasks/status',
			catalog: '/[guid=uuid]/tasks/catalog',
			status: '/[guid=uuid]/tasks/status',
			table: '/[guid=uuid]/tasks/table'
		}
	},
	// Impact measurement
	indicators: {
		icon: ChartLine,
		module: 'impact_measurement',
		views: {
			default: '/[guid=uuid]/indicators/catalog',
			catalog: '/[guid=uuid]/indicators/catalog',
			table: '/[guid=uuid]/indicators/table'
		}
	},
	reports: {
		icon: Chapter,
		module: 'impact_measurement',
		views: {
			default: '/[guid=uuid]/reports/catalog',
			catalog: '/[guid=uuid]/reports/catalog'
		}
	},
	// Resource planning
	resources: {
		icon: Resources,
		module: 'resource_planning',
		views: {
			default: '/[guid=uuid]/resources/catalog',
			catalog: '/[guid=uuid]/resources/catalog',
			table: '/[guid=uuid]/resources/table'
		},
		isAvailable: ({ features }) => features.useResourceWorkspace()
	},
	// Knowledge transfer
	help: {
		icon: Help,
		module: 'knowledge_transfer',
		views: {
			default: '/[guid=uuid]/help/catalog',
			catalog: '/[guid=uuid]/help/catalog'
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
			default: '/[guid=uuid]/guides/catalog',
			catalog: '/[guid=uuid]/guides/catalog',
			table: '/[guid=uuid]/guides/table'
		}
	},
	knowledge: {
		icon: BookOpen,
		module: 'knowledge_transfer',
		views: {
			default: '/[guid=uuid]/knowledge/catalog',
			catalog: '/[guid=uuid]/knowledge/catalog',
			level: '/[guid=uuid]/knowledge/level',
			table: '/[guid=uuid]/knowledge/table'
		}
	},
	// Rules
	'set-of-rules': {
		icon: Gavel,
		module: 'rules',
		views: {
			default: '/[guid=uuid]/set-of-rules/catalog',
			catalog: '/[guid=uuid]/set-of-rules/catalog',
			status: '/[guid=uuid]/set-of-rules/status',
			table: '/[guid=uuid]/set-of-rules/table'
		}
	},
	rules: {
		icon: RuleDatabase,
		module: 'rules',
		views: {
			default: '/[guid=uuid]/rules/catalog',
			catalog: '/[guid=uuid]/rules/catalog'
		}
	},
	// Organizing
	pages: {
		icon: LandingPage,
		module: 'organizing',
		views: {
			default: '/[guid=uuid]/pages/catalog',
			catalog: '/[guid=uuid]/pages/catalog'
		}
	},
	templates: {
		icon: Template,
		module: 'organizing',
		views: {
			default: '/[guid=uuid]/templates',
			catalog: '/[guid=uuid]/templates'
		}
	},
	categories: {
		icon: Tag,
		module: 'organizing',
		views: {
			default: '/[guid=uuid]/categories',
			level: '/[guid=uuid]/categories'
		},
		isAvailable: ({ owner, ability }) =>
			ability.can('create', containerOfType(payloadTypes.enum.category, owner))
	},
	overview: {
		icon: Objects,
		module: 'organizing',
		views: {
			default: '/[guid=uuid]/all/catalog',
			catalog: '/[guid=uuid]/all/catalog',
			table: '/[guid=uuid]/all/table'
		}
	},
	users: {
		icon: UsersGroup,
		module: 'organizing',
		views: {
			default: '/[guid=uuid]/user-management'
		},
		isAvailable: ({ owner, ability }) => ability.can('manage-users', owner),
		fixed: true
	}
} satisfies Record<OrganizationWorkspaceKey, WorkspaceDeclaration<OrganizationContextRouteId>>);

export const workspaceByKey: Record<string, WorkspaceDefinition> = Object.fromEntries(
	workspaces.map((w) => [w.key, w])
);

// The page of a program, measure or goal is none of its workspaces, like the
// landing page of an organization. The level board with its table, the
// monitoring and the permissions keep their routes below `/all`, although they
// are workspaces of their own.
const programWorkspaces = defineWorkspaces({
	templates: {
		icon: Template,
		module: 'organizing',
		views: {
			default: '/[guid=uuid]/[contentGuid=uuid]/templates/catalog',
			catalog: '/[guid=uuid]/[contentGuid=uuid]/templates/catalog'
		},
		isAvailable: ({ features }) => features.useTemplateWorkspaces()
	},
	permissions: {
		icon: Users,
		module: 'organizing',
		fixed: true,
		views: {
			default: '/[guid=uuid]/[contentGuid=uuid]/all/members'
		},
		isAvailable: ({ owner, ability }) => ability.can('manage-users', owner)
	},
	level: {
		icon: Level,
		module: 'goal_setting',
		views: {
			default: '/[guid=uuid]/[contentGuid=uuid]/all/level',
			level: '/[guid=uuid]/[contentGuid=uuid]/all/level',
			table: '/[guid=uuid]/[contentGuid=uuid]/all/table'
		}
	},
	measures: {
		icon: Clipboard,
		module: 'implementation_planning',
		views: {
			default: '/[guid=uuid]/[contentGuid=uuid]/measures/status',
			status: '/[guid=uuid]/[contentGuid=uuid]/measures/status'
		}
	},
	monitoring: {
		icon: ChartBar,
		module: 'implementation_planning',
		views: {
			default: '/[guid=uuid]/[contentGuid=uuid]/all/monitoring'
		}
	},
	indicators: {
		icon: ChartLine,
		module: 'impact_measurement',
		views: {
			default: '/[guid=uuid]/[contentGuid=uuid]/indicators/catalog',
			catalog: '/[guid=uuid]/[contentGuid=uuid]/indicators/catalog'
		},
		// shown where the organizational unit or organization shows its own
		isAvailable: ({ organization, organizationalUnit }) =>
			workspaceChoiceOf(organizationalUnit ?? organization, organization).includes('indicators')
	},
	resources: {
		icon: Resources,
		module: 'resource_planning',
		views: {
			default: '/[guid=uuid]/[contentGuid=uuid]/resources/catalog',
			catalog: '/[guid=uuid]/[contentGuid=uuid]/resources/catalog'
		},
		isAvailable: ({ features }) => features.useResourcePlanning()
	}
} satisfies Record<ProgramWorkspaceKey, WorkspaceDeclaration<ContentOverlayRouteId>>);

const measureWorkspaces = defineWorkspaces({
	templates: {
		icon: Template,
		module: 'organizing',
		views: {
			default: '/[guid=uuid]/[contentGuid=uuid]/templates/catalog',
			catalog: '/[guid=uuid]/[contentGuid=uuid]/templates/catalog'
		},
		isAvailable: ({ features }) => features.useTemplateWorkspaces()
	},
	permissions: {
		icon: Users,
		module: 'organizing',
		fixed: true,
		views: {
			default: '/[guid=uuid]/[contentGuid=uuid]/all/members'
		},
		isAvailable: ({ owner, ability }) => ability.can('manage-users', owner)
	},
	tasks: {
		icon: ClipboardCheck,
		module: 'implementation_planning',
		views: {
			default: '/[guid=uuid]/[contentGuid=uuid]/tasks/status',
			status: '/[guid=uuid]/[contentGuid=uuid]/tasks/status'
		}
	},
	monitoring: {
		icon: ChartBar,
		module: 'implementation_planning',
		views: {
			default: '/[guid=uuid]/[contentGuid=uuid]/all/monitoring'
		}
	},
	iooi: {
		icon: Column,
		module: 'impact_measurement',
		views: {
			default: '/[guid=uuid]/[contentGuid=uuid]/iooi/board'
		}
	}
} satisfies Record<MeasureWorkspaceKey, WorkspaceDeclaration<ContentOverlayRouteId>>);

const goalWorkspaces = defineWorkspaces({
	iooi: {
		icon: Column,
		module: 'impact_measurement',
		views: {
			default: '/[guid=uuid]/[contentGuid=uuid]/iooi/board'
		}
	}
} satisfies Record<GoalWorkspaceKey, WorkspaceDeclaration<ContentOverlayRouteId>>);

/**
 * Returns whose workspaces a view offers that shows the given container: those
 * of the container itself, except for a page, which offers the workspaces of
 * the organizational unit or organization it is shown in.
 */
export function workspaceOwnerOf(
	container: Container<AnyPayload>,
	organizationContext: Container<OrganizationPayload | OrganizationalUnitPayload>
): Container<AnyPayload> {
	return isPageContainer(container) ? organizationContext : container;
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

/**
 * Returns the keys of the workspaces that the given owner chose to show
 * besides the fixed ones, whether they are available or not. None are chosen
 * if the list is empty, and the schema of the owner holds its default choice.
 * An organizational unit that has not chosen for itself follows the given
 * organization.
 */
export function workspaceChoiceOf(
	owner: Container<AnyPayload>,
	organization: Container<OrganizationPayload>
): string[] {
	if (isOrganizationalUnitContainer(owner)) {
		return owner.payload.visibleWorkspaces ?? organization.payload.visibleWorkspaces;
	}
	return ('visibleWorkspaces' in owner.payload && owner.payload.visibleWorkspaces) || [];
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
	const chosen = chosenWorkspaces(
		definitions,
		workspaceChoiceOf(context.owner, context.organization)
	);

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
	const choice =
		('visibleWorkspaces' in container.payload && container.payload.visibleWorkspaces) || [];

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
 *   workspaceChoiceOf.
 */
export function getVisibleWorkspaces(ctx: VisibilityContext): WorkspaceDefinition[] {
	const { organization, features, ability } = ctx;
	const organizationalUnit = ctx.organizationalUnit ?? undefined;
	const organizationContext = organizationalUnit ?? organization;
	const owner = workspaceOwnerOf(ctx.container ?? organizationContext, organizationContext);

	return chosenWorkspaces(workspacesOf(owner), workspaceChoiceOf(owner, organization)).filter(
		(workspace) =>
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
 * Returns the workspace among the given ones that has a view with the given
 * route ID, e.g. `/[guid=uuid]/strategies/catalog` → workspaces['strategies'].
 */
export function workspaceFromRouteId(
	routeId: RouteId | null,
	candidates: WorkspaceDefinition[] = workspaces
): WorkspaceDefinition | null {
	return candidates.find((w) => Object.values(w.views).some((id) => id === routeId)) ?? null;
}

/**
 * Returns the route ID of the page to show when switching to an organization
 * or organizational unit with the given workspaces from the page with the
 * given route ID: the same view if one of them has it, the dots board if
 * shown, and the landing page otherwise.
 */
export function routeIdToSwitchTo(
	routeId: RouteId | null,
	candidates: WorkspaceDefinition[]
): OrganizationContextRouteId {
	return isOrganizationContextRouteId(routeId) &&
		(routeId === '/[guid=uuid]/dots' || workspaceFromRouteId(routeId, candidates))
		? routeId
		: '/[guid=uuid]';
}
