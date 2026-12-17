import { describeTarget, type Action } from "../scenario/model.js";

/** Short French label of an action, for the storyboard and messages. */
export function describeAction(action: Action): string {
  switch (action.kind) {
    case "goto":
      return `ouvrir ${action.url}`;
    case "click":
      return `cliquer sur ${describeTarget(action.target)}`;
    case "point":
      return `montrer ${describeTarget(action.target)}`;
    case "type":
      return `saisir « ${action.text} »`;
    case "select":
      return `choisir « ${action.value} »`;
    case "scroll":
      return action.to ? `défiler jusqu'à ${describeTarget(action.to)}` : `défiler de ${action.by} px`;
    case "waitFor":
      return `attendre ${describeTarget(action.target)}`;
    case "wait":
      return `pause de ${action.ms} ms`;
  }
}
