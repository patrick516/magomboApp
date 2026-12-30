// lib/screens/notifications_screen.dart
//
// In-app notification inbox behind the home-screen bell.

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../config/app_colors.dart';
import '../models/app_notification.dart';
import '../providers/content_provider.dart';
import '../services/api/notification_api.dart';
import '../utils/date_format.dart';

class NotificationsScreen extends ConsumerStatefulWidget {
  const NotificationsScreen({super.key});

  @override
  ConsumerState<NotificationsScreen> createState() => _NotificationsScreenState();
}

class _NotificationsScreenState extends ConsumerState<NotificationsScreen> {
  final _api = NotificationApi();
  bool _busy = false;

  Future<void> _markRead(AppNotification n) async {
    if (n.isRead) return;
    try {
      await _api.markRead(n.id);
      ref.invalidate(notificationsProvider);
    } catch (_) {
      // Silent — the badge refresh on next open will catch up.
    }
  }

  Future<void> _markAllRead() async {
    setState(() => _busy = true);
    try {
      await _api.markAllRead();
      ref.invalidate(notificationsProvider);
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Could not update. Try again.')),
        );
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  IconData _iconFor(String type) => switch (type) {
        'GROUP_JOIN' => Icons.groups_outlined,
        'PRAYER_REQUEST' => Icons.volunteer_activism_outlined,
        'PRAYER_CLAIMED' => Icons.person_pin_circle_outlined,
        _ => Icons.notifications_outlined,
      };

  @override
  Widget build(BuildContext context) {
    final notificationsAsync = ref.watch(notificationsProvider);

    return Scaffold(
      appBar: AppBar(
        title: const Text('Notifications'),
        actions: [
          TextButton(
            onPressed: _busy ? null : _markAllRead,
            child: const Text('Mark all read', style: TextStyle(color: Colors.white, fontSize: 12)),
          ),
        ],
      ),
      body: RefreshIndicator(
        color: AppColors.accent,
        onRefresh: () async {
          ref.invalidate(notificationsProvider);
          await ref.read(notificationsProvider.future);
        },
        child: notificationsAsync.when(
          loading: () => const Center(child: CircularProgressIndicator()),
          error: (err, _) => ListView(
            children: [
              const SizedBox(height: 200),
              Center(
                child: Text('Could not load notifications.\n$err',
                    textAlign: TextAlign.center),
              ),
            ],
          ),
          data: (notifications) {
            if (notifications.isEmpty) {
              return ListView(
                children: const [
                  SizedBox(height: 200),
                  Center(
                    child: Text(
                      'No notifications yet.',
                      style: TextStyle(color: AppColors.textSecondary),
                    ),
                  ),
                ],
              );
            }
            return ListView.separated(
              padding: const EdgeInsets.all(16),
              itemCount: notifications.length,
              separatorBuilder: (_, __) => const SizedBox(height: 8),
              itemBuilder: (context, index) {
                final n = notifications[index];
                return Material(
                  color: n.isRead ? AppColors.surface : AppColors.accent.withValues(alpha: 0.06),
                  borderRadius: BorderRadius.circular(10),
                  child: InkWell(
                    borderRadius: BorderRadius.circular(10),
                    onTap: () => _markRead(n),
                    child: Container(
                      padding: const EdgeInsets.all(14),
                      decoration: BoxDecoration(
                        borderRadius: BorderRadius.circular(10),
                        border: Border.all(
                          color: n.isRead ? const Color(0xFFD8D3C4) : AppColors.accent,
                        ),
                      ),
                      child: Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Icon(_iconFor(n.type), size: 20, color: AppColors.primary),
                          const SizedBox(width: 10),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Row(
                                  children: [
                                    Expanded(
                                      child: Text(
                                        n.title,
                                        style: TextStyle(
                                          fontSize: 13,
                                          fontWeight:
                                              n.isRead ? FontWeight.w600 : FontWeight.w700,
                                          color: AppColors.primary,
                                        ),
                                      ),
                                    ),
                                    if (!n.isRead)
                                      const Icon(Icons.circle,
                                          size: 8, color: AppColors.accent),
                                  ],
                                ),
                                const SizedBox(height: 4),
                                Text(
                                  n.body,
                                  style: const TextStyle(
                                      fontSize: 12, color: AppColors.textPrimary),
                                ),
                                const SizedBox(height: 6),
                                Text(
                                  n.createdAt != null
                                      ? formatSimpleDate(n.createdAt!)
                                      : '',
                                  style: const TextStyle(
                                      fontSize: 10, color: AppColors.textSecondary),
                                ),
                              ],
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                );
              },
            );
          },
        ),
      ),
    );
  }
}