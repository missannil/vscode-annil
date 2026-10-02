import { ChunkComponent, DefineComponent, RootComponent } from "annil";

const root = RootComponent()({});
type Root = typeof root;

const customBtn = ChunkComponent<Root>()({
  events: {
    customBtn_tap() {},
  },
});

DefineComponent({ name: "chunkEventDefinition", rootComponent: root, subComponents: [customBtn] });
