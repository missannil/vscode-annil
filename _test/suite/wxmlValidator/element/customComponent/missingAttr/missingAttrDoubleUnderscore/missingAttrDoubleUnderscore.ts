import { CustomComponent, DefineComponent, RootComponent } from "annil";
import type { $SubInline } from "~/subInline/index.js";

const rootComponent = RootComponent()({
  data: {
    subGoods: {},
  },
});
type Root = typeof rootComponent;
type TestSubInline = Omit<$SubInline, "properties"> & { properties: Partial<$SubInline["properties"]> };

const subInline = CustomComponent<Root, TestSubInline>()({
  // @ts-expect-error 此字段故意使用带双下划线的内部名称。
  inherit: { subInline__subInline: "subGoods" },
});

DefineComponent({ name: "missingAttrDoubleUnderscore", rootComponent, subComponents: [subInline] });
