import { BRAND_FACTS } from "@/lib/content";

export const metadata = {
  title: "Portal Sign In",
  description:
    `Sign in to your ${BRAND_FACTS.name} institute admin, teacher, or platform workspace.`,
  alternates: {
    canonical: "/login",
  },
};

export default function LoginLayout({ children }) {
  return children;
}
