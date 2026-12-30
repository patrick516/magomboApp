// lib/models/app_notification.dart

/// In-app notification shown behind the home-screen bell.
class AppNotification {
  final String id;
  final String type; // GROUP_JOIN | PRAYER_REQUEST | PRAYER_CLAIMED
  final String title;
  final String body;
  final String? refId;
  final String? readAt;
  final String? createdAt;

  AppNotification({
    required this.id,
    required this.type,
    required this.title,
    required this.body,
    this.refId,
    this.readAt,
    this.createdAt,
  });

  bool get isRead => readAt != null;

  factory AppNotification.fromJson(Map<String, dynamic> json) => AppNotification(
        id: json['id'] as String,
        type: json['type'] as String? ?? 'GENERAL',
        title: json['title'] as String? ?? '',
        body: json['body'] as String? ?? '',
        refId: json['refId'] as String?,
        readAt: json['readAt'] as String?,
        createdAt: json['createdAt'] as String?,
      );
}
