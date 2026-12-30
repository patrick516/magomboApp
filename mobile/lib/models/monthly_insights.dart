// lib/models/monthly_insights.dart

/// Monthly report returned by GET /api/analytics/monthly.
class MonthlyInsights {
  final String month;
  final int prayerNew;
  final int prayerChecked;
  final int prayerDone;
  final int prayerTotal;
  final int testimoniesShared;
  final int testimoniesRead;
  final int testimoniesArchived;
  final int usersActive;
  final int usersNew;
  final int usersTotal;
  final int groupJoins;
  final int groupPosts;
  final int groupComments;
  final int groupMembers;
  final int liveSessions;
  final int liveMinutes;
  final int sermonThemes;
  final int sermonRecordings;
  final int donationCount;
  final int donationAmount;
  final int announcements;

  MonthlyInsights({
    required this.month,
    required this.prayerNew,
    required this.prayerChecked,
    required this.prayerDone,
    required this.prayerTotal,
    required this.testimoniesShared,
    required this.testimoniesRead,
    required this.testimoniesArchived,
    required this.usersActive,
    required this.usersNew,
    required this.usersTotal,
    required this.groupJoins,
    required this.groupPosts,
    required this.groupComments,
    required this.groupMembers,
    required this.liveSessions,
    required this.liveMinutes,
    required this.sermonThemes,
    required this.sermonRecordings,
    required this.donationCount,
    required this.donationAmount,
    required this.announcements,
  });

  factory MonthlyInsights.fromJson(Map<String, dynamic> json) {
    final prayer = (json['prayerRequests'] as Map<String, dynamic>?) ?? {};
    final testimonies = (json['testimonies'] as Map<String, dynamic>?) ?? {};
    final appUsers = (json['appUsers'] as Map<String, dynamic>?) ?? {};
    final groups = (json['groups'] as Map<String, dynamic>?) ?? {};
    final live = (json['live'] as Map<String, dynamic>?) ?? {};
    final sermons = (json['sermons'] as Map<String, dynamic>?) ?? {};
    final donations = (json['donations'] as Map<String, dynamic>?) ?? {};
    final announcements = (json['announcements'] as Map<String, dynamic>?) ?? {};

    int pick(Map<String, dynamic> m, String key) => (m[key] as num?)?.toInt() ?? 0;

    return MonthlyInsights(
      month: json['month'] as String? ?? '',
      prayerNew: pick(prayer, 'new'),
      prayerChecked: pick(prayer, 'checked'),
      prayerDone: pick(prayer, 'done'),
      prayerTotal: pick(prayer, 'total'),
      testimoniesShared: pick(testimonies, 'shared'),
      testimoniesRead: pick(testimonies, 'read'),
      testimoniesArchived: pick(testimonies, 'archived'),
      usersActive: pick(appUsers, 'active'),
      usersNew: pick(appUsers, 'new'),
      usersTotal: pick(appUsers, 'total'),
      groupJoins: pick(groups, 'joins'),
      groupPosts: pick(groups, 'posts'),
      groupComments: pick(groups, 'comments'),
      groupMembers: pick(groups, 'members'),
      liveSessions: pick(live, 'sessions'),
      liveMinutes: pick(live, 'minutes'),
      sermonThemes: pick(sermons, 'themes'),
      sermonRecordings: pick(sermons, 'recordings'),
      donationCount: pick(donations, 'count'),
      donationAmount: pick(donations, 'amount'),
      announcements: pick(announcements, 'count'),
    );
  }
}
