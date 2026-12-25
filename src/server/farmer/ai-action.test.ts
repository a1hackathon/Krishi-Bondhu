import { describe, expect, it } from "vitest";

import { parseAssistantOutput, takeAction } from "./ai-provider";

describe("Krishi AI actions", () => {
  it("takes a valid action line out of the reply", () => {
    const reply = parseAssistantOutput('The task form is open, check and confirm.\nACTION: {"type":"addTask","title":"পাট বোনা","dueDate":"2027-01-02"}');
    expect(reply.content).toBe("The task form is open, check and confirm.");
    expect(reply.action).toEqual({ type: "addTask", title: "পাট বোনা", dueDate: "2027-01-02" });
    expect(reply.options).toBeUndefined();
  });

  it("drops a bad field but keeps the action", () => {
    expect(takeAction('ok\nACTION: {"type":"addCost","title":"Urea","amount":"850","date":"next week"}').action)
      .toEqual({ type: "addCost", title: "Urea", amount: 850 });
  });

  it("drops unknown types, windows and broken JSON", () => {
    expect(takeAction('x\nACTION: {"type":"deleteAll"}')).toEqual({ text: "x" });
    expect(takeAction('x\nACTION: {"type":"open","window":"admin"}')).toEqual({ text: "x" });
    expect(takeAction("x\nACTION: {oops}")).toEqual({ text: "x" });
  });

  it("leaves replies without an action alone", () => {
    expect(takeAction("Just advice.")).toEqual({ text: "Just advice." });
  });
});
