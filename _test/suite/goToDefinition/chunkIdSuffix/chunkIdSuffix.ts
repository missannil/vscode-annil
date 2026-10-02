import { ChunkComponent, DefineComponent, RootComponent } from "annil";

const root = RootComponent()({});
type Root = typeof root;

const customBtn = ChunkComponent<Root>()({});

DefineComponent({ name: "chunkIdSuffix", rootComponent: root, subComponents: [customBtn] });
