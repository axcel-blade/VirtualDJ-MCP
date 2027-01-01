/** One way to reach VirtualDJ. Scripts are checked by script.ts before they get here. */
export interface VdjAdapter {
  readonly source: "virtualdj" | "mock";
  /** Run an action. Resolves to VirtualDJ's own answer: whether it accepted the script. */
  execute(script: string): Promise<boolean>;
  /** Read a value as text. */
  query(script: string): Promise<string>;
}
