// lib/screens/prayer_requests_screen.dart
//
// Pastor inbox: every prayer request, with the claim workflow —
// NEW (unclaimed) -> claim -> CHECKED (prayer item) -> mark done -> PRAYED_FOR.

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../config/app_colors.dart';
import '../models/prayer_request.dart';
import '../providers/content_provider.dart';
import '../services/api/prayer_request_api.dart';
import '../utils/pdf_export.dart';

class PrayerRequestsScreen extends ConsumerStatefulWidget {
  const PrayerRequestsScreen({super.key});

  @override
  ConsumerState<PrayerRequestsScreen> createState() => _PrayerRequestsScreenState();
}

class _PrayerRequestsScreenState extends ConsumerState<PrayerRequestsScreen> {
  final _api = PrayerRequestApi();
  String _filter = 'NEW';
  bool _busy = false;

  static const _filters = {
    'NEW': 'New',
    'CHECKED': 'Prayer List',
    'PRAYED_FOR': 'Done',
    'ALL': 'All',
  };

  Future<void> _claim(PrayerRequest request) async {
    setState(() => _busy = true);
    try {
      await _api.claim(request.id);
      ref.invalidate(prayerRequestsProvider);
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Claimed — this is now on your prayer list.')),
        );
      }
    } on DioException catch (e) {
      if (!mounted) return;
      if (e.response?.statusCode == 409) {
        final message = (e.response?.data as Map<String, dynamic>?)?['message'] as String?;
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(message ?? 'Another pastor already claimed this request.')),
        );
        ref.invalidate(prayerRequestsProvider);
      } else {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Could not claim. Check your connection and try again.')),
        );
      }
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Could not claim. Check your connection and try again.')),
        );
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _markDone(PrayerRequest request) async {
    setState(() => _busy = true);
    try {
      await _api.markDone(request.id);
      ref.invalidate(prayerRequestsProvider);
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Could not update. Check your connection and try again.')),
        );
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _exportPdf(List<PrayerRequest> all) async {
    final rows = _filter == 'ALL'
        ? all
        : all.where((r) => r.status == _filter).toList();
    await exportPrayerRequestsPdf(
      rows,
      statusFilterLabel: _filters[_filter],
    );
  }

  @override
  Widget build(BuildContext context) {
    final requestsAsync = ref.watch(prayerRequestsProvider);

    return Scaffold(
      appBar: AppBar(
        title: const Text('Prayer Requests'),
        actions: [
          IconButton(
            tooltip: 'Export to PDF',
            icon: const Icon(Icons.picture_as_pdf_outlined, color: Colors.white),
            onPressed: () {
              final all = requestsAsync.value;
              if (all == null || all.isEmpty) {
                ScaffoldMessenger.of(context).showSnackBar(
                  const SnackBar(content: Text('Nothing to export yet.')),
                );
                return;
              }
              _exportPdf(all);
            },
          ),
        ],
      ),
      body: RefreshIndicator(
        color: AppColors.accent,
        onRefresh: () async {
          ref.invalidate(prayerRequestsProvider);
          await ref.read(prayerRequestsProvider.future);
        },
        child: requestsAsync.when(
          loading: () => const Center(child: CircularProgressIndicator()),
          error: (err, _) => ListView(
            children: [
              const SizedBox(height: 200),
              Center(child: Text('Could not load prayer requests.\n$err', textAlign: TextAlign.center)),
            ],
          ),
          data: (requests) {
            final visible = _filter == 'ALL'
                ? requests
                : requests.where((r) => r.status == _filter).toList();

            return Column(
              children: [
                Padding(
                  padding: const EdgeInsets.fromLTRB(16, 12, 16, 4),
                  child: SingleChildScrollView(
                    scrollDirection: Axis.horizontal,
                    child: Row(
                      children: _filters.entries
                          .map((entry) => Padding(
                                padding: const EdgeInsets.only(right: 8),
                                child: ChoiceChip(
                                  label: Text(entry.value),
                                  selected: _filter == entry.key,
                                  selectedColor: AppColors.accent,
                                  labelStyle: TextStyle(
                                    fontSize: 12,
                                    color: _filter == entry.key
                                        ? Colors.white
                                        : AppColors.textPrimary,
                                    fontWeight: FontWeight.w600,
                                  ),
                                  onSelected: (_) => setState(() => _filter = entry.key),
                                ),
                              ))
                          .toList(),
                    ),
                  ),
                ),
                Expanded(
                  child: visible.isEmpty
                      ? ListView(
                          children: const [
                            SizedBox(height: 160),
                            Center(
                              child: Text(
                                'No prayer requests here.',
                                style: TextStyle(color: AppColors.textSecondary),
                              ),
                            ),
                          ],
                        )
                      : ListView.separated(
                          padding: const EdgeInsets.all(16),
                          itemCount: visible.length,
                          separatorBuilder: (_, __) => const SizedBox(height: 10),
                          itemBuilder: (context, index) =>
                              _RequestCard(
                                request: visible[index],
                                busy: _busy,
                                onClaim: () => _claim(visible[index]),
                                onMarkDone: () => _markDone(visible[index]),
                              ),
                        ),
                ),
              ],
            );
          },
        ),
      ),
    );
  }
}

class _StatusChip extends StatelessWidget {
  final String status;
  const _StatusChip({required this.status});

  @override
  Widget build(BuildContext context) {
    final (label, color) = switch (status) {
      'NEW' => ('New', AppColors.accent),
      'CHECKED' => ('Prayer list', AppColors.primaryLight),
      'PRAYED_FOR' => ('Done', AppColors.success),
      _ => (status, AppColors.textSecondary),
    };
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.12),
        borderRadius: BorderRadius.circular(20),
      ),
      child: Text(label, style: TextStyle(fontSize: 10, fontWeight: FontWeight.w700, color: color)),
    );
  }
}

class _RequestCard extends StatelessWidget {
  final PrayerRequest request;
  final bool busy;
  final VoidCallback onClaim;
  final VoidCallback onMarkDone;

  const _RequestCard({
    required this.request,
    required this.busy,
    required this.onClaim,
    required this.onMarkDone,
  });

  @override
  Widget build(BuildContext context) {
    final requester = request.isAnonymous || request.requesterName == null || request.requesterName!.isEmpty
        ? 'Anonymous'
        : request.requesterName!;

    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: const Color(0xFFD8D3C4)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(requester,
                    style: const TextStyle(fontSize: 11, color: AppColors.textSecondary)),
              ),
              _StatusChip(status: request.status),
            ],
          ),
          const SizedBox(height: 8),
          Text(request.message,
              style: const TextStyle(fontSize: 13, color: AppColors.textPrimary)),
          if (request.claimedBy != null && request.claimedBy!.isNotEmpty) ...[
            const SizedBox(height: 8),
            Row(
              children: [
                const Icon(Icons.person_pin_circle_outlined,
                    size: 14, color: AppColors.primaryLight),
                const SizedBox(width: 4),
                Expanded(
                  child: Text(
                    request.isChecked
                        ? 'Prayer item with ${request.claimedBy}'
                        : 'Prayed for by ${request.claimedBy}',
                    style: const TextStyle(
                        fontSize: 11, color: AppColors.primaryLight, fontWeight: FontWeight.w600),
                  ),
                ),
              ],
            ),
          ],
          const SizedBox(height: 10),
          Row(
            children: [
              if (request.isNew)
                _ActionButton(
                  label: 'Claim as prayer item',
                  color: AppColors.accent,
                  busy: busy,
                  onTap: onClaim,
                ),
              if (request.isChecked)
                _ActionButton(
                  label: 'Mark done',
                  color: AppColors.success,
                  busy: busy,
                  onTap: onMarkDone,
                ),
            ],
          ),
        ],
      ),
    );
  }
}

class _ActionButton extends StatelessWidget {
  final String label;
  final Color color;
  final bool busy;
  final VoidCallback onTap;

  const _ActionButton({
    required this.label,
    required this.color,
    required this.busy,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return OutlinedButton(
      onPressed: busy ? null : onTap,
      style: OutlinedButton.styleFrom(
        foregroundColor: color,
        side: BorderSide(color: color),
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
        visualDensity: VisualDensity.compact,
      ),
      child: Text(label, style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w600)),
    );
  }
}