// lib/providers/content_provider.dart

import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../models/announcement.dart';
import '../models/app_notification.dart';
import '../models/monthly_insights.dart';
import '../models/prayer_request.dart';
import '../models/small_group.dart';
import '../models/testimony.dart';
import '../services/api/announcement_api.dart';
import '../services/api/insights_api.dart';
import '../services/api/notification_api.dart';
import '../services/api/prayer_request_api.dart';
import '../services/api/small_group_api.dart';
import '../services/api/testimony_api.dart';

final announcementsProvider = FutureProvider<List<Announcement>>((ref) async {
  return AnnouncementApi().listAnnouncements();
});

final smallGroupsProvider = FutureProvider<List<SmallGroup>>((ref) async {
  return SmallGroupApi().listSmallGroups();
});

/// Member feed — published, not archived.
final testimoniesProvider = FutureProvider<List<Testimony>>((ref) async {
  return TestimonyApi().listApprovedTestimonies();
});

/// Pastor inbox — every prayer request, filtered client-side.
final prayerRequestsProvider = FutureProvider<List<PrayerRequest>>((ref) async {
  return PrayerRequestApi().list();
});

/// Pastor view — every testimony with read/archive state.
final allTestimoniesProvider = FutureProvider<List<Testimony>>((ref) async {
  return TestimonyApi().listAll();
});

/// In-app notifications for this device (bell badge source).
final notificationsProvider = FutureProvider<List<AppNotification>>((ref) async {
  return NotificationApi().list();
});

final unreadNotificationsProvider = FutureProvider<int>((ref) async {
  final list = await ref.watch(notificationsProvider.future);
  return list.where((n) => !n.isRead).length;
});

/// Monthly Insights — family key is "YYYY-MM".
final monthlyInsightsProvider =
    FutureProvider.family<MonthlyInsights, String>((ref, month) async {
  return InsightsApi().getMonthly(month);
});