"use client";

import {
	OrganizationSwitcher,
	Show,
	SignInButton,
	UserButton,
} from "@clerk/nextjs";

export default function AppHeader() {
	return (
		<header className="sticky top-0 z-50 border-b border-base-300 bg-base-100 shadow-sm flex flex-col items-center">
			<nav
				className="navbar min-h-16 gap-3 px-4 py-2 md:px-8"
				aria-label="Main navigation"
			>
				<div className="flex min-w-0 flex-1 items-center">
					<p className="h-auto text-lg font-black text-primary-content sm:text-xl md:text-2xl lg:text-4xl">
						Bastet Grocer
					</p>
				</div>

				<div className="flex min-w-0 shrink-0 items-center gap-2">
					<Show when="signed-in">
						<div className="hidden items-center gap-2 md:flex">
							<OrganizationSwitcher
								hidePersonal
								afterCreateOrganizationUrl="/shopping-list"
								afterSelectOrganizationUrl="/shopping-list"
							/>

							<UserButton />
						</div>

						<div className="flex items-center md:hidden">
							<UserButton />
						</div>
					</Show>

					<Show when="signed-out">
						<div className="flex items-center gap-2">
							<SignInButton mode="modal" forceRedirectUrl="/shopping-list">
								<button
									type="button"
									className="btn btn-soft btn-neutral btn-sm sm:btn-md"
								>
									Sign In
								</button>
							</SignInButton>
						</div>
					</Show>
				</div>
			</nav>

			<Show when="signed-in">
				<div className="flex w-full justify-center border-t border-base-300 px-4 py-2 md:hidden">
					<div className="mx-auto flex w-full max-w-6xl justify-center overflow-visible">
						<OrganizationSwitcher
							hidePersonal
							afterCreateOrganizationUrl="/shopping-list"
							afterSelectOrganizationUrl="/shopping-list"
						/>
					</div>
				</div>
			</Show>
		</header>
	);
}
