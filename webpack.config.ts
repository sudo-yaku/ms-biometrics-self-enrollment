import { Args, baseConfig } from "@udx-node/configuration-files/webpack";

export default () => {
    const args: Partial<Args> = {
        entrypoints: "./src/apps/*/app.ts",
        artifactPart: "dirname"
    }

    return baseConfig(args);
};
