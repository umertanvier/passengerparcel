import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/dashboard/page-skeleton";
import { ProfileForm } from "@/components/dashboard/profile-form";
import { VerifiedPhones } from "@/components/phone/verified-phones";
import { requireUser } from "@/server/auth";
import { getListingDeps } from "@/server/listings";
import { listVerifiedPhones } from "@/server/phone/service";
import { isPhoneVerificationAvailable } from "@/server/phone";

export const metadata: Metadata = { title: "Profile" };

export default function ProfilePage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Profile />
    </Suspense>
  );
}

async function Profile() {
  const user = await requireUser("/dashboard/profile");
  const phones = await listVerifiedPhones(getListingDeps(), user.id);
  const date = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "UTC" });
  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold text-navy">Profile</h1>
        <p className="mt-1 text-muted-foreground">
          Your public display name and account email. Contact preferences are set on each listing.
        </p>
      </div>
      <ProfileForm name={user.name} email={user.email} />
      <section
        id="phones"
        aria-labelledby="phones-title"
        className="scroll-mt-24 space-y-3 rounded-2xl border bg-white p-5 sm:p-6"
      >
        <div>
          <h2 id="phones-title" className="font-display text-lg font-semibold text-navy">
            Verified phone numbers
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            WhatsApp and phone-call numbers must be verified by text before they can go on a
            listing. Verification only shows the number receives texts. It isn’t an identity check,
            and verified numbers are never shown unless you add them to a listing.
          </p>
        </div>
        <VerifiedPhones
          canVerify={isPhoneVerificationAvailable()}
          phones={phones.map((p) => ({
            id: p.id,
            display: p.display,
            verifiedAt: date.format(p.verifiedAt),
          }))}
        />
      </section>
    </div>
  );
}
