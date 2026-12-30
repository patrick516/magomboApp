// lib/models/testimony.dart

class Testimony {
  final String? id;
  final String? authorName;
  final bool isAnonymous;
  final String message;
  final String? createdAt;
  final String? deviceId;
  /// Global pastoral state — any pastor's read applies to all pastors.
  final String? readAt;
  final String? archivedAt;

  Testimony({
    this.id,
    this.authorName,
    this.isAnonymous = false,
    required this.message,
    this.createdAt,
    this.deviceId,
    this.readAt,
    this.archivedAt,
  });

  bool get isRead => readAt != null;
  bool get isArchived => archivedAt != null;

  Map<String, dynamic> toJson() => {
        'message': message,
        'authorName': isAnonymous ? null : authorName,
        'isAnonymous': isAnonymous,
        'deviceId': deviceId,
      };

  factory Testimony.fromJson(Map<String, dynamic> json) => Testimony(
        id: json['id'] as String,
        authorName: json['authorName'] as String?,
        isAnonymous: json['isAnonymous'] as bool? ?? false,
        message: json['message'] as String,
        createdAt: json['createdAt'] as String?,
        readAt: json['readAt'] as String?,
        archivedAt: json['archivedAt'] as String?,
      );
}