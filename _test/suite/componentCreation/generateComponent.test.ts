import { assert } from "#deps";
import { describe, it as test } from "mocha";
import { generateComponentFiles } from "../../../_src/componentCreation/generateComponent.js";

describe("Annil 组件模板渲染", () => {
  test("组件片段替换名称并提供合法的 TS 标识符", () => {
    const files = generateComponentFiles(
      { kind: "component", name: "test-card" },
      (fileType) =>
        fileType === "typescript"
          ? "const {{componentVariable}} = \"$1\";\nexport type ${{componentTypeName}} = {}"
          : fileType,
    );

    assert.deepStrictEqual(files.map((file) => file.fileName), [
      "test-card.ts",
      "test-card.json",
      "test-card.wxml",
      "test-card.wxss",
    ]);
    assert.strictEqual(files[0]?.content, "const annilTestCard = \"test-card\";\nexport type $TestCard = {}");
  });

  test("页面路径只生成一个前导斜杠", () => {
    const files = generateComponentFiles(
      { kind: "page", name: "profile", pagePath: "/pages/profile/profile" },
      (fileType) => fileType === "typescript" ? "const pagePath = \"/$2\";" : fileType,
    );

    assert.strictEqual(files[0]?.content, "const pagePath = \"/pages/profile/profile\";");
  });

  test("拒绝无效名称和缺少页面路径", () => {
    assert.throws(() => generateComponentFiles({ kind: "component", name: "../outside" }), /组件名称/);
    assert.throws(() => generateComponentFiles({ kind: "page", name: "profile" }), /--page-path/);
  });
});
