// lib/models/prayer_request.dart

class PrayerRequestSubmission {
  final String message;
  final String? requesterName;
  final bool isAnonymous;
  final String? deviceId;

  PrayerRequestSubmission({
    required this.message,
    this.requesterName,
    this.isAnonymous = false,
    this.deviceId,
  });

  Map<String, dynamic> toJson() => {
        'message': message,
        'requesterName': isAnonymous ? null : requesterName,
        'isAnonymous': isAnonymous,
        'deviceId': deviceId,
      };
}

/// A prayer request as seen by pastors in the inbox.
class PrayerRequest {
  final String id;
  final String? requesterName;
  final bool isAnonymous;
  final String message;
  /// NEW (unclaimed) | CHECKED (claimed as a prayer item) | PRAYED_FOR (done).
  final String status;
  final String? claimedBy;
  final String? claimedAt;
  final String? createdAt;

  PrayerRequest({
    required this.id,
    this.requesterName,
    this.isAnonymous = false,
    required this.message,
    this.status = 'NEW',
    this.claimedBy,
    this.claimedAt,
    this.createdAt,
  });

  bool get isNew => status == 'NEW';
  bool get isChecked => status == 'CHECKED';
  bool get isDone => status == 'PRAYED_FOR';

  factory PrayerRequest.fromJson(Map<String, dynamic> json) => PrayerRequest(
        id: json['id'] as String,
        requesterName: json['requesterName'] as String?,
        isAnonymous: json['isAnonymous'] as bool? ?? false,
        message: json['message'] as String,
        status: json['status'] as String? ?? 'NEW',
        claimedBy: json['claimedBy'] as String?,
        claimedAt: json['claimedAt'] as String?,
        createdAt: json['createdAt'] as String?,
      );
}
