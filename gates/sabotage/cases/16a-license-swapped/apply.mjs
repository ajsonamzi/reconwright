// Replaces LICENSE with the opening of the MIT licence (assembled at run time).
import { writeFileSync } from "node:fs";

const opening = ["Permission is hereby granted,", "free of charge, to any person obtaining a copy"];
writeFileSync("LICENSE", `MIT License\n\nCopyright (c) 2026\n\n${opening.join(" ")} of this software.\n`);
