import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

// Vitest globals remain disabled; clean up every mounted React tree explicitly.
afterEach(cleanup);
