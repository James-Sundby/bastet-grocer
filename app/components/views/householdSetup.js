"use client";

import { CreateOrganization, OrganizationSwitcher } from "@clerk/nextjs";
import Toast from "../atoms/toast";

export default function HouseholdSetup({
	toasts,
	afterCreateOrganizationUrl,
	afterSelectOrganizationUrl,
}) {
	return (
		<main className="flex flex-1 flex-col items-center bg-base-200 px-4 pt-4 pb-[calc(env(safe-area-inset-bottom)+1rem)] md:px-8 md:pt-8 md:pb-[calc(env(safe-area-inset-bottom)+2rem)]">
			<section className="flex w-full max-w-xl flex-col gap-4 rounded-box border border-base-300 bg-base-100 p-4 text-center sm:p-6">
				<div className="flex flex-col gap-1">
					<h1 className="text-3xl font-bold leading-tight">
						Create a Household
					</h1>

					<p className="text-sm text-base-content/75">
						Create or select a household before using shared grocery lists.
					</p>
				</div>

				<div className="flex min-w-0 justify-center">
					<CreateOrganization
						afterCreateOrganizationUrl={afterCreateOrganizationUrl}
						skipInvitationScreen={false}
					/>
				</div>

				<div className="flex flex-col gap-2 border-t border-base-300 pt-4">
					<p className="text-xs font-bold uppercase tracking-[0.2em] text-base-content/60">
						Already have one?
					</p>

					<div className="flex justify-center">
						<OrganizationSwitcher
							afterCreateOrganizationUrl={afterCreateOrganizationUrl}
							afterSelectOrganizationUrl={afterSelectOrganizationUrl}
						/>
					</div>
				</div>
			</section>

			<Toast toasts={toasts} />
		</main>
	);
}
