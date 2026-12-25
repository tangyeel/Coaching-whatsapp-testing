import { BRAND_FACTS } from "@/lib/content";

export const metadata = {
  title: "Institute Enquiry",
  description:
    `Submit an enquiry for ${BRAND_FACTS.name} on Starter, Growth, or Pro with published yearly INR tiers.`,
  alternates: {
    canonical: "/signup",
  },
};

export default function SignupLayout({ children }) {
  return children;
}
