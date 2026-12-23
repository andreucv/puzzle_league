import { NotificationType } from '$prisma/enums';
import type { NotificationIntent } from './dispatcher';

/** The competition fields the league notifications need (creator + co-organizers are the recipients). */
export interface LeagueNotificationCompetition {
	id: number;
	name: string;
	creatorId: string;
	coorganizerAssignments: { userId: string }[];
}

export interface LeagueNotificationLeague {
	id: string;
	name: string;
}

/** Deep link to the "Official leagues" card on the competition edit page, where opt-out lives. */
export function officialLeaguesEditLink(competitionId: number): string {
	return `/competition/edit/${competitionId}#official-leagues`;
}

function organizerUserIds(competition: LeagueNotificationCompetition): string[] {
	return [...new Set([competition.creatorId, ...competition.coorganizerAssignments.map((a) => a.userId)])];
}

/** LEAGUE_COMPETITION_INCLUDED: the competition now counts in an official league. */
export function notificationsForLeagueInclusion(
	competition: LeagueNotificationCompetition,
	league: LeagueNotificationLeague
): NotificationIntent[] {
	return [
		{
			userIds: organizerUserIds(competition),
			type: NotificationType.LEAGUE_COMPETITION_INCLUDED,
			title: 'notifications.titles.league_competition_included',
			message: 'notifications.messages.league_competition_included',
			link: officialLeaguesEditLink(competition.id),
			data: { competitionName: competition.name, leagueName: league.name, leagueId: league.id }
		}
	];
}

/** LEAGUE_COMPETITION_EXCLUDED: an admin excluded the competition, with a reason. */
export function notificationsForLeagueExclusion(
	competition: LeagueNotificationCompetition,
	league: LeagueNotificationLeague,
	reason: string
): NotificationIntent[] {
	return [
		{
			userIds: organizerUserIds(competition),
			type: NotificationType.LEAGUE_COMPETITION_EXCLUDED,
			title: 'notifications.titles.league_competition_excluded',
			message: 'notifications.messages.league_competition_excluded',
			link: officialLeaguesEditLink(competition.id),
			data: { competitionName: competition.name, leagueName: league.name, leagueId: league.id, reason }
		}
	];
}
