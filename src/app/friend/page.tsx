import type { Metadata } from "next";
import { Intake } from "@/components/Intake";

export const metadata: Metadata = { title: "Baton · Help a friend" };

/** Friend mode: same pipeline, words to say instead of a staff reply, and a link to pass on. */
export default function FriendPage() {
  return <Intake initialRole="Friend" />;
}
