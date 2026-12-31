/** How a workflow Skill (ADR 0016) is told from any other, and how a screen names it. */
export const isWorkflow = (name: string): boolean => name.startsWith('workflow-');
export const shortWorkflowName = (name: string): string => name.replace(/^workflow-/, '').replace(/\.md$/, '');
