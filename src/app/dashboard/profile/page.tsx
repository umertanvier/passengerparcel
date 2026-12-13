import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/dashboard/page-skeleton";
import { ProfileForm } from "@/components/dashboard/profile-form";
import { requireUser } from "@/server/auth";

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
  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold text-navy">Profile</h1>
        <p className="mt-1 text-muted-foreground">
          Your public display name and account email. Contact preferences are set on each listing.
        </p>
      </div>
      <ProfileForm name={user.name} email={user.email} />
    </div>
  );
}
