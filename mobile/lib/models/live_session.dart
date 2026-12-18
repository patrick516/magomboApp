class LiveSession {
  final String id;
  final String preacherId;
  final String? preacherName;
  final String? preacherPosition;
  final String title;
  final String status; // 'LIVE' | 'ENDED'
  final String? facebookVideoUrl; // public watch link the pastor pastes — safe for members
  // Public HLS address for the in-app player (self-hosted media server).
  final String? playbackUrl;
  // RTMPS ingest creds — ONLY ever present in the pastor's own start
  // response (feature flag on). Never in /current, never persisted.
  final String? rtmpServerUrl;
  final String? rtmpStreamKey;
  final String startedAt;
  final String? endedAt;

  LiveSession({
    required this.id,
    required this.preacherId,
    this.preacherName,
    this.preacherPosition,
    required this.title,
    required this.status,
    this.facebookVideoUrl,
    this.playbackUrl,
    this.rtmpServerUrl,
    this.rtmpStreamKey,
    required this.startedAt,
    this.endedAt,
  });

  factory LiveSession.fromJson(Map<String, dynamic> json) => LiveSession(
        id: json['id'] as String,
        preacherId: json['preacherId'] as String,
        preacherName: json['preacher']?['name'] as String?,
        preacherPosition: json['preacher']?['position'] as String?,
        title: json['title'] as String,
        status: json['status'] as String,
        facebookVideoUrl: json['facebookVideoUrl'] as String?,
        playbackUrl: json['playbackUrl'] as String?,
        rtmpServerUrl: json['rtmpServerUrl'] as String?,
        rtmpStreamKey: json['rtmpStreamKey'] as String?,
        startedAt: json['startedAt'] as String,
        endedAt: json['endedAt'] as String?,
      );
}
