import { prisma, accelerateEnabled } from '$lib/database/create_prisma_client';
import { Role } from '$prisma/enums';

// ---------------------------------------------------------------------------
// getUserWithRoles cache (Prisma Accelerate)
// ---------------------------------------------------------------------------
// getUserWithRoles runs in the root layout on every navigation, so it is cached
// per user via a tag. Every mutation that writes one of its selected fields
// (roles, locale, phone, location, prompt timestamps, visibility flags) must
// call invalidateUserWithRolesCache so the change is visible on the next
// navigation instead of after the TTL.

// Accelerate tags allow only alphanumerics and underscores; sanitize defensively.
function userWithRolesCacheTag(userId: string) {
    return `user_with_roles_${userId.replace(/[^a-zA-Z0-9_]/g, '_')}`;
}

export async function invalidateUserWithRolesCache(userId: string) {
    if (!accelerateEnabled) return;
    try {
        // $accelerate only exists on the extended client; the shared client is
        // typed as the base PrismaClient, hence the cast (same pattern as cacheStrategy).
        const accelerate = (prisma as unknown as {
            $accelerate: { invalidate: (input: { tags: string[] }) => Promise<unknown> };
        }).$accelerate;
        await accelerate.invalidate({ tags: [userWithRolesCacheTag(userId)] });
    } catch (error) {
        // Non-fatal: the stale entry still expires after ttl+swr (≤2 min).
        console.error('Error invalidating user-with-roles cache:', error);
    }
}

export async function getRoleAssignments(userId: string) {
    try {
        const user = await prisma.user.findUnique({
            where: { id: userId },
            include: { roleAssignments: true }
        });

        return user?.roleAssignments;
    }
    catch (error) {
        console.error('Error getting user role assignments:', error);
        throw error;
    }
}

export async function getUserWithRoles(authUser: { id: string }) {
    try {
        const user = await prisma.user.findUnique({
            where: { id: authUser.id },
            ...(accelerateEnabled
                ? {
                    cacheStrategy: {
                        ttl: 60,
                        swr: 60,
                        tags: [userWithRolesCacheTag(authUser.id)]
                    } as unknown as never
                }
                : {}),
            select: {
                name: true,
                country: true,
                postalCode: true,
                locationPromptLastChecked: true,
                phonePrefix: true,
                phoneNumber: true,
                phonePromptLastChecked: true,
                locale: true,
                localePromptLastChecked: true,
                publicProfileVisibility: true,
                publicResultsVisibility: true,
                roleAssignments: true
            }
        });

        // Hydrate the auth user with additional data from the database
        if (user) {
            return {
                ...authUser,
                name: user.name,
                country: user.country,
                postalCode: user.postalCode,
                locationPromptLastChecked: user.locationPromptLastChecked,
                phonePrefix: user.phonePrefix,
                phoneNumber: user.phoneNumber,
                phonePromptLastChecked: user.phonePromptLastChecked,
                locale: user.locale,
                localePromptLastChecked: user.localePromptLastChecked,
                publicProfileVisibility: user.publicProfileVisibility,
                publicResultsVisibility: user.publicResultsVisibility,
                roleAssignments: user.roleAssignments
            };
        }

        return { ...authUser, country: null, postalCode: null, locationPromptLastChecked: null, phonePrefix: null, phoneNumber: null, phonePromptLastChecked: null, locale: null, localePromptLastChecked: null, publicProfileVisibility: true, publicResultsVisibility: true, roleAssignments: [] };
    }
    catch (error) {
        console.error('Error getting user with roles:', error);
        throw error;
    }
}

export async function getUsersNameAndEmail() {
    try {
        const users = await prisma.user.findMany({
            select: {
                name: true,
                email: true
            }
        });

        return users;
    } catch (error) {
        console.error('Error getting all users:', error);
        throw error;
    }
}

export async function getUsers() {
    try {
        const users = await prisma.user.findMany({
            select: {
                id: true,
                name: true,
                email: true,
                image: true
            }
        });

        return users;
    } catch (error) {
        console.error('Error getting all users:', error);
        throw error;
    }
}

// ---------------------------------------------------------------------------
// User search (DB-backed, bounded)
// ---------------------------------------------------------------------------

const USER_SEARCH_MIN_LENGTH = 3;
const USER_SEARCH_LIMIT = 5;

/**
 * Any authenticated user can run this search, so it must not leak email data:
 * a query containing '@' matches only an exact address, anything else matches
 * names only. Email is never matched by substring (that would let callers
 * rebuild addresses one character at a time) and is never returned.
 */
export async function searchUsers(query: string) {
    const q = query.trim();
    if (q.length < USER_SEARCH_MIN_LENGTH) {
        return [];
    }

    return prisma.user.findMany({
        where: q.includes('@')
            ? { email: { equals: q, mode: 'insensitive' } }
            : { name: { contains: q, mode: 'insensitive' } },
        select: {
            id: true,
            name: true,
            image: true
        },
        orderBy: { name: 'asc' },
        take: USER_SEARCH_LIMIT
    });
}

// ---------------------------------------------------------------------------
// Public profile
// ---------------------------------------------------------------------------

export async function getPublicProfile(userId: string) {
    return prisma.user.findUnique({
        where: { id: userId },
        select: {
            id: true,
            name: true,
            email: true,
            image: true,
            country: true,
            phonePrefix: true,
            phoneNumber: true,
            createdAt: true,
            publicProfileVisibility: true
        }
    });
}

export async function isPrivilegedViewer(viewerId: string): Promise<boolean> {
    const viewerRoles = await prisma.roleAssignment.findMany({
        where: { userId: viewerId },
        select: { role: true }
    });

    return viewerRoles.some(
        (r) => r.role === Role.ORGANIZER || r.role === Role.ADMIN
    );
}

// ---------------------------------------------------------------------------
// Profile account & mutations
// ---------------------------------------------------------------------------

export async function getUserAccountProvider(userId: string) {
    const account = await prisma.account.findFirst({
        where: { userId },
        select: { providerId: true }
    });
    return account ? { provider: account.providerId } : { provider: 'credential' };
}

export async function updateUserLocation(userId: string, country: string | null, postalCode: string | null) {
    const user = await prisma.user.update({
        where: { id: userId },
        data: { country, postalCode, updatedAt: new Date() }
    });
    await invalidateUserWithRolesCache(userId);
    return user;
}

export async function updateUserName(userId: string, name: string) {
    const user = await prisma.user.update({
        where: { id: userId },
        data: { name, updatedAt: new Date() }
    });
    await invalidateUserWithRolesCache(userId);
    return user;
}

export async function updateUserVisibility(userId: string, field: 'publicProfileVisibility' | 'publicResultsVisibility', value: boolean) {
    const user = await prisma.user.update({
        where: { id: userId },
        data: { [field]: value, updatedAt: new Date() }
    });
    await invalidateUserWithRolesCache(userId);
    return user;
}

export async function updateUserLocale(userId: string, locale: string | null) {
    const user = await prisma.user.update({
        where: { id: userId },
        data: { locale, updatedAt: new Date() }
    });
    await invalidateUserWithRolesCache(userId);
    return user;
}

// ---------------------------------------------------------------------------
// Onboarding
// ---------------------------------------------------------------------------

export async function getOnboardingFlags(userId: string) {
    return prisma.user.findUnique({
        where: { id: userId },
        include: {
            accounts: {
                where: { providerId: 'credential' },
                select: { id: true },
                take: 1,
            },
        },
    });
}

export async function getUnclaimedExternalParticipantsMatchingName(userName: string) {
    const allUnclaimed = await prisma.externalParticipant.findMany({
        where: { claimedById: null },
        include: {
            createdBy: { select: { id: true, name: true } },
            entries: {
                include: {
                    category: {
                        include: {
                            competition: { select: { id: true, name: true } },
                        },
                    },
                },
            },
        },
        orderBy: { createdAt: 'desc' },
    });

    const userNameLower = userName.toLowerCase();
    return allUnclaimed.filter((ui) => {
        const nameLower = ui.name.toLowerCase();
        return nameLower.includes(userNameLower) || userNameLower.includes(nameLower);
    });
}

export async function hasMatchingUnclaimedExternalParticipants(userName: string): Promise<boolean> {
    const unclaimed = await prisma.externalParticipant.findMany({
        where: { claimedById: null },
        select: { name: true },
        take: 100,
    });
    const userNameLower = userName.toLowerCase();
    return unclaimed.some((ui) => {
        const nameLower = ui.name.toLowerCase();
        return nameLower.includes(userNameLower) || userNameLower.includes(nameLower);
    });
}

export async function markExternalParticipantsChecked(userId: string) {
    return prisma.user.update({
        where: { id: userId },
        data: { externalParticipantsLastChecked: new Date() },
    });
}

export async function markEmailVerificationSkipped(userId: string) {
    return prisma.user.update({
        where: { id: userId },
        data: { emailVerificationPromptLastChecked: new Date() },
    });
}

export async function saveLocationForUser(userId: string, country: string | null, postalCode: string | null) {
    const user = await prisma.user.update({
        where: { id: userId },
        data: {
            country: country || null,
            postalCode: postalCode || null,
            locationPromptLastChecked: new Date(),
            updatedAt: new Date(),
        },
    });
    await invalidateUserWithRolesCache(userId);
    return user;
}

export async function skipLocationPrompt(userId: string) {
    const user = await prisma.user.update({
        where: { id: userId },
        data: { locationPromptLastChecked: new Date() },
    });
    await invalidateUserWithRolesCache(userId);
    return user;
}

export async function claimExternalParticipants(userId: string, externalParticipantIds: string[]) {
    return prisma.$transaction(async (tx) => {
        const externalParticipants = await tx.externalParticipant.findMany({
            where: { id: { in: externalParticipantIds }, claimedById: null },
            include: {
                entries: true,
                createdBy: { select: { id: true, name: true } },
            },
        });

        if (externalParticipants.length !== externalParticipantIds.length) {
            throw new Error('Some participations are already claimed or not found.');
        }

        for (const externalParticipant of externalParticipants) {
            await tx.externalParticipant.update({
                where: { id: externalParticipant.id },
                data: { claimedById: userId },
            });

            for (const record of externalParticipant.entries) {
                await tx.entry.update({
                    where: { id: record.id },
                    data: {
                        users: { connect: { id: userId } },
                        externalParticipants: { disconnect: { id: externalParticipant.id } },
                    },
                });
            }
        }

        return externalParticipants;
    });
}
