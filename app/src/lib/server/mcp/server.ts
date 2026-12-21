import { createMcpHandler, McpServer } from '@modelcontextprotocol/server';
import { getOrganizationMemberships, getPool } from '$lib/server/db';
import {
	listMcpContainerCategories,
	listMcpContainerCategoryValues
} from '$lib/server/mcp/categories';
import { getMcpContainer, searchMcpContainers } from '$lib/server/mcp/containers';
import { contentSectionTypes } from '$lib/server/mcp/contracts/creation';
import { dataViewSectionParentTypes } from '$lib/server/mcp/contracts/sections';
import { createMcpContainer, createMcpContainers } from '$lib/server/mcp/creation';
import {
	addMcpCustomCollectionSection,
	updateMcpCustomCollectionSection
} from '$lib/server/mcp/customCollections';
import { attachMcpIndicator } from '$lib/server/mcp/indicators';
import { setMcpActualData } from '$lib/server/mcp/actualData';
import { addMcpSection, reorderMcpSections, updateMcpSection } from '$lib/server/mcp/sections';
import { listMcpOrganizationalUnits } from '$lib/server/mcp/organizationalUnits';
import {
	addMcpContainerRelation,
	listMcpContainerRelations,
	removeMcpContainerRelation
} from '$lib/server/mcp/relations';
import { updateMcpContainer } from '$lib/server/mcp/update';
import { createMcpImageUpload } from '$lib/server/mcp/uploads';
import { registerPayloadSchemaResources } from '$lib/server/mcp/resources/payloadSchemas';
import { loadMcpUserContext } from '$lib/server/mcp/userContext';
import { searchMcpOrganizationUsers } from '$lib/server/mcp/users';
import {
	registerAttachIndicatorTool,
	type AttachIndicatorDependencies
} from '$lib/server/mcp/tools/attachIndicator';
import {
	registerAddContainerRelationTool,
	type AddContainerRelationDependencies
} from '$lib/server/mcp/tools/addContainerRelation';
import {
	registerAddCustomCollectionSectionTool,
	type AddCustomCollectionSectionDependencies
} from '$lib/server/mcp/tools/addCustomCollectionSection';
import {
	registerAddSectionTool,
	type AddSectionDependencies
} from '$lib/server/mcp/tools/addSection';
import {
	registerCreateContainerTool,
	type CreateContainerDependencies
} from '$lib/server/mcp/tools/createContainer';
import {
	registerCreateContainersTool,
	type CreateContainersDependencies
} from '$lib/server/mcp/tools/createContainers';
import {
	registerCreateImageUploadTool,
	type CreateImageUploadDependencies
} from '$lib/server/mcp/tools/createImageUpload';
import {
	registerRemoveContainerRelationTool,
	type RemoveContainerRelationDependencies
} from '$lib/server/mcp/tools/removeContainerRelation';
import {
	registerSetActualDataTool,
	type SetActualDataDependencies
} from '$lib/server/mcp/tools/setActualData';
import {
	registerUpdateContainerTool,
	type UpdateContainerDependencies
} from '$lib/server/mcp/tools/updateContainer';
import {
	registerUpdateCustomCollectionSectionTool,
	type UpdateCustomCollectionSectionDependencies
} from '$lib/server/mcp/tools/updateCustomCollectionSection';
import {
	registerUpdateSectionTool,
	type UpdateSectionDependencies
} from '$lib/server/mcp/tools/updateSection';
import {
	registerGetContainerTool,
	type GetContainerDependencies
} from '$lib/server/mcp/tools/getContainer';
import { registerGetPayloadSchemaTool } from '$lib/server/mcp/tools/getPayloadSchema';
import {
	registerListOrganizationalUnitsTool,
	type ListOrganizationalUnitsDependencies
} from '$lib/server/mcp/tools/listOrganizationalUnits';
import {
	registerListMyOrganizationsTool,
	type ListMyOrganizationsDependencies
} from '$lib/server/mcp/tools/listMyOrganizations';
import {
	registerListContainerCategoriesTool,
	type ListContainerCategoriesDependencies
} from '$lib/server/mcp/tools/listContainerCategories';
import {
	registerListContainerCategoryValuesTool,
	type ListContainerCategoryValuesDependencies
} from '$lib/server/mcp/tools/listContainerCategoryValues';
import {
	registerListContainerRelationsTool,
	type ListContainerRelationsDependencies
} from '$lib/server/mcp/tools/listContainerRelations';
import {
	registerReorderSectionsTool,
	type ReorderSectionsDependencies
} from '$lib/server/mcp/tools/reorderSections';
import {
	registerSearchContainersTool,
	type SearchContainersDependencies
} from '$lib/server/mcp/tools/searchContainers';
import {
	registerSearchOrganizationUsersTool,
	type SearchOrganizationUsersDependencies
} from '$lib/server/mcp/tools/searchOrganizationUsers';
import packageMetadata from '../../../../package.json';

type McpServerDependencies = AddContainerRelationDependencies &
	AddCustomCollectionSectionDependencies &
	AddSectionDependencies &
	AttachIndicatorDependencies &
	CreateContainerDependencies &
	CreateContainersDependencies &
	CreateImageUploadDependencies &
	GetContainerDependencies &
	ListContainerCategoriesDependencies &
	ListContainerCategoryValuesDependencies &
	ListContainerRelationsDependencies &
	ListMyOrganizationsDependencies &
	ListOrganizationalUnitsDependencies &
	ReorderSectionsDependencies &
	SearchContainersDependencies &
	SearchOrganizationUsersDependencies &
	RemoveContainerRelationDependencies &
	SetActualDataDependencies &
	UpdateContainerDependencies &
	UpdateCustomCollectionSectionDependencies &
	UpdateSectionDependencies;

// The sections of the "Add section" menu of the web application, by the tools
// that add and change them.
const sectionInstructions = [
	`Sections, as the "Add section" menu of the web application offers them, are added with one of three tools.`,
	`Sections with content of their own are containers: create them with create_container and an is-section-of parent relation, and change them with update_container (${contentSectionTypes.join(', ')}).`,
	`Sections that show related data, such as the goals, tasks or progress of a measure, are added with add_section and changed with update_section (${Object.keys(
		dataViewSectionParentTypes
	).join(', ')}).`,
	'Embedded objects (custom_collection) are added with add_custom_collection_section and changed with update_custom_collection_section.',
	'Goals, measures, simple measures, knowledge and rules become sections of a program as its parts, created with create_container and an is-part-of-program parent relation.',
	'New sections are appended after the existing ones; change their order with reorder_sections.'
].join(' ');

const defaultDependencies: McpServerDependencies = {
	async addContainerRelation(auth, input) {
		return (await getPool()).connect(addMcpContainerRelation({ ...input, ...auth }));
	},
	async addCustomCollectionSection(auth, input) {
		return (await getPool()).connect(addMcpCustomCollectionSection({ ...input, ...auth }));
	},
	async addSection(auth, input) {
		return (await getPool()).connect(addMcpSection({ ...input, ...auth }));
	},
	async attachIndicator(auth, input) {
		return (await getPool()).connect(attachMcpIndicator({ ...input, ...auth }));
	},
	async createContainer(auth, input) {
		return (await getPool()).connect(createMcpContainer({ ...input, ...auth }));
	},
	async createContainers(auth, input) {
		return (await getPool()).connect(createMcpContainers({ ...input, ...auth }));
	},
	async createImageUpload({ userId }, input) {
		return createMcpImageUpload({ ...input, userId });
	},
	async getContainer(userId, guid) {
		return (await getPool()).connect(getMcpContainer({ guid, userId }));
	},
	async listContainerCategories(userId, input) {
		return (await getPool()).connect(listMcpContainerCategories({ ...input, userId }));
	},
	async listContainerCategoryValues(userId, input) {
		return (await getPool()).connect(listMcpContainerCategoryValues({ ...input, userId }));
	},
	async listContainerRelations(userId, input) {
		return (await getPool()).connect(listMcpContainerRelations({ ...input, userId }));
	},
	async listOrganizationalUnits(userId, input) {
		return (await getPool()).connect(listMcpOrganizationalUnits({ ...input, userId }));
	},
	async listOrganizationMemberships(userId) {
		return (await getPool()).connect(getOrganizationMemberships(userId));
	},
	async reorderSections(auth, input) {
		return (await getPool()).connect(reorderMcpSections({ ...input, ...auth }));
	},
	async searchContainers(userId, input) {
		return (await getPool()).connect(async (connection) => {
			const user = await loadMcpUserContext(connection, userId);
			return searchMcpContainers({ ...input, connection, user });
		});
	},
	async searchOrganizationUsers(userId, input) {
		return (await getPool()).connect(searchMcpOrganizationUsers({ ...input, userId }));
	},
	async removeContainerRelation(auth, input) {
		return (await getPool()).connect(removeMcpContainerRelation({ ...input, ...auth }));
	},
	async setActualData(auth, input) {
		return (await getPool()).connect(setMcpActualData({ ...input, ...auth }));
	},
	async updateContainer(auth, input) {
		return (await getPool()).connect(updateMcpContainer({ ...input, ...auth }));
	},
	async updateCustomCollectionSection(auth, input) {
		return (await getPool()).connect(updateMcpCustomCollectionSection({ ...input, ...auth }));
	},
	async updateSection(auth, input) {
		return (await getPool()).connect(updateMcpSection({ ...input, ...auth }));
	}
};

export function createKnotDotsMcpHandler(dependencies: McpServerDependencies) {
	return createMcpHandler(
		({ authInfo }) => {
			const server = new McpServer(
				{
					name: packageMetadata.name,
					version: packageMetadata.version
				},
				{
					instructions: `Before calling create_container, create_containers or update_container, get the schema of each payload type you write with get_payload_schema, or read it from knotdots://schemas/payloads. Pass update_container the revision from the latest get_container, create_container, create_containers or update_container response for that container; there is no need to read it again after your own writes. Look up category keys and values with list_container_categories and list_container_category_values instead of guessing them; categories and their values are category and term containers, created and changed with the container tools. The description and body fields are GitHub-flavored Markdown. Content cannot be made public through these tools; only a person can do that in the web application. Call list_container_relations before add_container_relation or remove_container_relation; relations read as subject, predicate, object. Attach indicators to measures and goals with attach_indicator, which creates the effect or objective that links them; record actual values of an indicator with set_actual_data. Upload image files with create_image_upload and put the URL it returns into image fields such as image or imageRight; other image URLs are refused. ${sectionInstructions} Resource availability does not imply that a creation tool is available.`
				}
			);

			registerPayloadSchemaResources(server);

			registerAddContainerRelationTool(server, authInfo, dependencies);
			registerAddCustomCollectionSectionTool(server, authInfo, dependencies);
			registerAddSectionTool(server, authInfo, dependencies);
			registerAttachIndicatorTool(server, authInfo, dependencies);
			registerCreateContainerTool(server, authInfo, dependencies);
			registerCreateContainersTool(server, authInfo, dependencies);
			registerCreateImageUploadTool(server, authInfo, dependencies);
			registerGetContainerTool(server, authInfo, dependencies);
			registerGetPayloadSchemaTool(server);
			registerListContainerCategoriesTool(server, authInfo, dependencies);
			registerListContainerCategoryValuesTool(server, authInfo, dependencies);
			registerListContainerRelationsTool(server, authInfo, dependencies);
			registerListOrganizationalUnitsTool(server, authInfo, dependencies);
			registerListMyOrganizationsTool(server, authInfo, dependencies);
			registerReorderSectionsTool(server, authInfo, dependencies);
			registerSearchContainersTool(server, authInfo, dependencies);
			registerSearchOrganizationUsersTool(server, authInfo, dependencies);
			registerRemoveContainerRelationTool(server, authInfo, dependencies);
			registerSetActualDataTool(server, authInfo, dependencies);
			registerUpdateContainerTool(server, authInfo, dependencies);
			registerUpdateCustomCollectionSectionTool(server, authInfo, dependencies);
			registerUpdateSectionTool(server, authInfo, dependencies);

			return server;
		},
		{ legacy: 'stateless' }
	);
}

export const mcpHandler = createKnotDotsMcpHandler(defaultDependencies);
