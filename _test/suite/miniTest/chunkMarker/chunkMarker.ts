import { ChunkComponent, DefineComponent, RootComponent } from "annil";

const rootComponent = RootComponent()({});
type Root = typeof rootComponent;

const chunkInline = ChunkComponent<Root>()({});

DefineComponent({
  name: "chunkMarker",
  rootComponent,
  subComponents: [chunkInline],
});
