import { respond } from "@/lib/api";
import { endSession } from "@/lib/session";

export const POST = () => respond(endSession);
