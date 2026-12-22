import { assert, fs, path, vscode } from "#deps";
import { describe, it as test } from "mocha";
import { generatePython } from "../../../_src/miniTest/generator.js";
import { scanWxml } from "../../../_src/miniTest/scanner.js";

describe("miniTest 代码生成", () => {
  test("识别根元素、循环元素和条件元素", () => {
    const tags = scanWxml(
      `<view id="root" class="root"><block wx:for="{{items}}"><text id="item" class="item">文本</text></block><block wx:if="{{visible}}"><button id="action" class="action" /></block></view>`,
      ["class", "style"],
    );

    assert.deepStrictEqual(tags.map(tag => [tag.element.tagName, tag.isRoot, tag.scope]), [
      ["view", true, []],
      ["text", false, ["wxFor"]],
      ["button", false, ["wxIf"]],
    ]);
  });

  test("根据配置生成属性读取和组件信息方法", async () => {
    const content = await generatePython(
      "/workspace/components/card/card.wxml",
      `<view id="card" class="card" data-state="ready" bind:tap="onTap"><text id="title">标题</text></view>`,
      { outputPath: "miniTest/components", generatedAttributes: ["class", "style"] },
    );

    assert.match(content, /^# WXML: file:\/\/\/workspace\/components\/card\/card\.wxml$/m);
    assert.match(content, /class CardComponent\(Common\):/);
    assert.match(content, /def getClass\(self\) -> str:/);
    assert.match(content, /def tapCard\(self, count: int = 1\) -> None:/);
    assert.match(content, /def getInnerTextOfTitle\(self\) -> str:/);
    assert.match(content, /"card_data-state": str/);
    assert.match(content, /def assertComponentInfo\(/);
  });

  test("子组件 getter 返回包装类，循环子组件 getter 使用 List 后缀", async () => {
    const content = await generatePython(
      "/workspace/components/card/card.wxml",
      `<view><single-card cid="one" /><block wx:if="{{visible}}"><optional-card cid="two" /></block><block wx:for="{{items}}"><list-card cid="three" /></block></view>`,
      { outputPath: "miniTest/components", generatedAttributes: ["class", "style"] },
    );

    assert.match(content, /def getSingleCardComponent\(self, cid: str\) -> SingleCardComponent:/);
    assert.match(content, /def getOptionalCardComponent\(self, cid: str\) -> OptionalCardComponent \| None:/);
    assert.match(content, /def getListCardComponentList\(self, cid: str\) -> List\[ListCardComponent\]:/);
    assert.match(content, /componentOptionalCard = self\.getOptionalCardComponent\("two"\)/);
    assert.match(content, /"single-card": self\.getSingleCardComponent\("one"\)\.getComponentInfo\(\)/);
    assert.match(
      content,
      /"optional-card": componentOptionalCard\.getComponentInfo\(\) if componentOptionalCard is not None else None/,
    );
    assert.match(
      content,
      /"list-card": \[component\.getComponentInfo\(\) for component in self\.getListCardComponentList\("three"\)\]/,
    );
  });

  test("使用 usingComponents 别名解析实际组件，同时保留别名方法名", async () => {
    const workspacePath = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
    if (workspacePath === undefined || workspacePath.length === 0) {
      throw new Error("VS Code workspace folder is not available");
    }
    const wxmlPath = path.join(
      workspacePath,
      "_test/suite/miniTest/fixtures/goodsAlias/miniprogram/components/goods/goods.wxml",
    );
    const content = await generatePython(
      wxmlPath,
      fs.readFileSync(wxmlPath, "utf8"),
      { outputPath: "miniTest/components", generatedAttributes: ["class", "style"] },
    );

    assert.match(
      content,
      /from miniTest\.components\.Himage import HimageComponent, HimageComponentInfo, PartialHimageComponentInfo/,
    );
    assert.match(
      content,
      /CustomComponentInfo = TypedDict\("CustomComponentInfo", \{\s+"goodsImage": HimageComponentInfo,/,
    );
    assert.match(
      content,
      /PartialCustomComponentInfo = TypedDict\("PartialCustomComponentInfo", \{\s+"goodsImage": PartialHimageComponentInfo,/,
    );
    assert.match(content, /"customComponents": CustomComponentInfo/);
    assert.match(content, /"customComponents": PartialCustomComponentInfo/);
    assert.match(content, /def getGoodsImageComponent\(self, cid: str\) -> HimageComponent:/);
    assert.match(content, /image\[id\$='\{cid\}'\]/);
    assert.match(content, /"goodsImage": self\.getGoodsImageComponent\("Himage"\)\.getComponentInfo\(\)/);
    assert.doesNotMatch(content, /miniTest\.components\.goodsImage/);
  });
});
