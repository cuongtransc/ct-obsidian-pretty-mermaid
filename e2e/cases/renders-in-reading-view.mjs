// A mermaid block in reading view is enhanced by the plugin.
const enhanced = 'return document.querySelectorAll(".markdown-preview-view svg.pretty-mermaid-enhanced, .markdown-preview-view .pretty-mermaid-enhanced svg").length';

export default async (t) => {
  const o = await t.start();
  const open = () => o.evaluate('await app.workspace.getLeaf().openFile(app.vault.getAbstractFileByPath("flow.md"),{state:{mode:"preview"}})');
  await open();
  await t.until("enhanced diagram", () => o.evaluate(enhanced), 10000);
  const text = await o.evaluate('return document.querySelector(".pretty-mermaid-enhanced").textContent');
  for (const label of ["Bắt đầu", "Xong"]) if (!text.includes(label)) throw new Error(`label missing: ${label}`);
};
