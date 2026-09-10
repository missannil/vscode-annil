import { RootComponent } from "annil";

const rootComponent = RootComponent()({
  data: {
    profile: { enabled: true },
    items: [1, 2, 3],
    tabEnabled: true,
    selectedProfile: { enabled: true },
    currentCenter: "shop",
  },
});

// eslint-disable-next-line @typescript-eslint/no-unused-expressions
rootComponent;
