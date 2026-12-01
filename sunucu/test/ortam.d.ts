import type { D1Migration } from "cloudflare:test";
import type { Ortam } from "../src/ortam";

declare global {
  namespace Cloudflare {
    interface Env extends Ortam {
      TEST_GOCLER: D1Migration[];
    }
  }
}
