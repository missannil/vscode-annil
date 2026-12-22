import { assert, fs, path, vscode } from "#deps";
import { describe, it as test } from "mocha";
import { generatePython } from "../../../../_src/miniTest/generator.js";
import { scanWxml } from "../../../../_src/miniTest/scanner.js";

describe("miniTest 自定义组件根元素定位", () => {
  test("根节点未被属性收集时仍使用真实根标签定位子组件", async () => {
    const workspacePath = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
    if (workspacePath === undefined || workspacePath.length === 0) {
      throw new Error("VS Code workspace folder is not available");
    }
    const wxmlPath = path.join(
      workspacePath,
      "_test/suite/miniTest/customComponentRoot/customComponentRoot.wxml",
    );
    const componentWxmlPath = path.join(
      workspacePath,
      "_test/suite/miniTest/customComponentRoot/components/nameCard/nameCard.wxml",
    );
    const componentWxml = fs.readFileSync(componentWxmlPath, "utf8");
    const componentTags = scanWxml(componentWxml, ["class", "style"]);
    const content = await generatePython(
      wxmlPath,
      fs.readFileSync(wxmlPath, "utf8"),
      { outputPath: "miniTest/components", generatedAttributes: ["class", "style"] },
    );

    assert.strictEqual(componentTags[0]?.element.tagName, "text");
    assert.strictEqual(componentTags[0]?.isRoot, false);
    assert.match(content, /def getNameCardRoot\(self, cid: str\) -> BaseElement:/);
    assert.match(content, /return self\.rootElement\.get_element\(f"view\[id\$='\{cid\}'\]"\)/);
    assert.match(content, /def getNameCardComponent\(self, cid: str\) -> NameCardComponent:/);
    assert.match(content, /NameCardComponent\(self\.getNameCardRoot\(cid\)\)/);
    assert.doesNotMatch(content, /getNameCardRoot\(self, cid: str\).*text\[/s);
  });
});
