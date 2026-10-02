import { ChunkComponent, DefineComponent, RootComponent } from "annil";

const root = RootComponent()({});
type Root = typeof root;

const customBtn = ChunkComponent<Root, "customBtn">()({
  data: {
    customBtn_label: "",
  },
  events: {
    customBtn_tap() {},
  },
});

DefineComponent({ name: "chunkEventSuffix", rootComponent: root, subComponents: [customBtn] });
