import type { DefaultSession, DefaultUser } from "next-auth";
import type { SessionImpersonation } from "@/lib/impersonation";

declare module "next-auth" {
  interface User extends DefaultUser {
    phone?: string | null;
    role?: string | null;
    address_street?: string | null;
    address_postal_code?: string | null;
    address_region?: string | null;
    createdAt?: string | Date | null;
    updatedAt?: string | Date | null;
    acceptedTerms?: boolean;
    acceptedTermsVersion?: string | null;
    lastLoginAt?: string | Date | null;
    devBypass?: boolean;
  }

  interface Session {
    user: DefaultSession["user"] & {
      id: string;
      phone?: string | null;
      company?: string | null;
      role?: string | null;
      address_street?: string | null;
      address_postal_code?: string | null;
      address_region?: string | null;
      createdAt?: string | Date | null;
      updatedAt?: string | Date | null;
      acceptedTerms?: boolean;
      acceptedTermsVersion?: string | null;
      lastLoginAt?: string | Date | null;
      devBypass?: boolean;
      accesses?: {
        customerId: number;
        role: string;
        customer?: {
          name?: string | null;
          customer_number?: number | null;
        } | null;
      }[];
    };
    /**
     * Set while an administrator acts as the user in `user` ("opptre som
     * bruker"): who the administrator is, and when it ends by itself.
     */
    impersonation?: SessionImpersonation;
  }
}
