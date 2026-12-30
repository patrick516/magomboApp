// lib/screens/pastor_testimonies_screen.dart
//
// Pastor view of every testimony: global read state, archive/restore, delete,
// and PDF export.

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../config/app_colors.dart';
import '../models/testimony.dart';
import '../providers/content_provider.dart';
import '../services/api/testimony_api.dart';
import '../utils/date_format.dart';
import '../utils/pdf_export.dart';

class PastorTestimoniesScreen extends ConsumerStatefulWidget {
  const PastorTestimoniesScreen({super.key});

  @override
  ConsumerState<PastorTestimoniesScreen> createState() => _PastorTestimoniesScreenState();
}

class _PastorTestimoniesScreenState extends ConsumerState<PastorTestimoniesScreen> {
  final _api = TestimonyApi();
  String _filter = 'ACTIVE';
  bool _busy = false;

  static const _filters = {
    'ACTIVE': 'All',
    'UNREAD': 'Unread',
    'ARCHIVED': 'Archived',
  };

  Future<void> _run(Future<void> Function() action, {String successMessage = ''}) async {
    setState(() => _busy = true);
    try {
      await action();
      ref.invalidate(allTestimoniesProvider);
      if (successMessage.isNotEmpty && mounted) {
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text(successMessage)));
      }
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

  Future<void> _confirmDelete(Testimony t) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Delete testimony?'),
        content: const Text('This permanently removes it from the app for everyone.'),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: const Text('Cancel'),
          ),
          TextButton(
            onPressed: () => Navigator.pop(context, true),
            child: const Text('Delete', style: TextStyle(color: AppColors.error)),
          ),
        ],
      ),
    );
    if (confirmed != true || t.id == null) return;
    await _run(() => _api.delete(t.id!), successMessage: 'Testimony deleted.');
  }

  Future<void> _exportPdf(List<Testimony> all) async {
    final rows = _filter == 'ARCHIVED'
        ? all.where((t) => t.isArchived).toList()
        : _filter == 'UNREAD'
            ? all.where((t) => !t.isRead && !t.isArchived).toList()
            : all.where((t) => !t.isArchived).toList();
    await exportTestimoniesPdf(rows, statusFilterLabel: _filters[_filter]);
  }

  @override
  Widget build(BuildContext context) {
    final testimoniesAsync = ref.watch(allTestimoniesProvider);

    return Scaffold(
      appBar: AppBar(
        title: const Text('Testimonies'),
        actions: [
          IconButton(
            tooltip: 'Export to PDF',
            icon: const Icon(Icons.picture_as_pdf_outlined, color: Colors.white),
            onPressed: () {
              final all = testimoniesAsync.value;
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
          ref.invalidate(allTestimoniesProvider);
          await ref.read(allTestimoniesProvider.future);
        },
        child: testimoniesAsync.when(
          loading: () => const Center(child: CircularProgressIndicator()),
          error: (err, _) => ListView(
            children: [
              const SizedBox(height: 200),
              Center(child: Text('Could not load testimonies.\n$err', textAlign: TextAlign.center)),
            ],
          ),
          data: (all) {
            final visible = _filter == 'ARCHIVED'
                ? all.where((t) => t.isArchived).toList()
                : _filter == 'UNREAD'
                    ? all.where((t) => !t.isRead && !t.isArchived).toList()
                    : all.where((t) => !t.isArchived).toList();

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
                                'No testimonies here.',
                                style: TextStyle(color: AppColors.textSecondary),
                              ),
                            ),
                          ],
                        )
                      : ListView.separated(
                          padding: const EdgeInsets.all(16),
                          itemCount: visible.length,
                          separatorBuilder: (_, __) => const SizedBox(height: 10),
                          itemBuilder: (context, index) {
                            final t = visible[index];
                            return _TestimonyCard(
                              testimony: t,
                              busy: _busy,
                              onMarkRead: t.isRead || t.isArchived
                                  ? null
                                  : () => _run(() => _api.markRead(t.id!),
                                      successMessage: 'Marked as read for all pastors.'),
                              onArchive: () => _run(
                                () => _api.setArchived(t.id!, !t.isArchived),
                                successMessage: t.isArchived
                                    ? 'Restored to the shared list.'
                                    : 'Archived — hidden from the member feed.',
                              ),
                              onDelete: () => _confirmDelete(t),
                            );
                          },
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

class _TestimonyCard extends StatelessWidget {
  final Testimony testimony;
  final bool busy;
  final VoidCallback? onMarkRead;
  final VoidCallback onArchive;
  final VoidCallback onDelete;

  const _TestimonyCard({
    required this.testimony,
    required this.busy,
    required this.onMarkRead,
    required this.onArchive,
    required this.onDelete,
  });

  @override
  Widget build(BuildContext context) {
    final t = testimony;
    final unread = !t.isRead && !t.isArchived;
    final author = t.isAnonymous || t.authorName == null || t.authorName!.isEmpty
        ? 'Anonymous'
        : t.authorName!;

    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(10),
        border: Border.all(
          color: unread ? AppColors.accent : const Color(0xFFD8D3C4),
          width: unread ? 1.5 : 1,
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              if (unread)
                const Padding(
                  padding: EdgeInsets.only(right: 6),
                  child: Icon(Icons.circle, size: 8, color: AppColors.accent),
                ),
              Expanded(
                child: Text(
                  author,
                  style: TextStyle(
                    fontSize: 12,
                    fontWeight: unread ? FontWeight.w700 : FontWeight.w600,
                    color: AppColors.primary,
                  ),
                ),
              ),
              if (t.isArchived)
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                  decoration: BoxDecoration(
                    color: AppColors.textSecondary.withValues(alpha: 0.12),
                    borderRadius: BorderRadius.circular(20),
                  ),
                  child: const Text('Archived',
                      style: TextStyle(fontSize: 10, fontWeight: FontWeight.w700, color: AppColors.textSecondary)),
                )
              else if (unread)
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                  decoration: BoxDecoration(
                    color: AppColors.accent.withValues(alpha: 0.12),
                    borderRadius: BorderRadius.circular(20),
                  ),
                  child: const Text('Unread',
                      style: TextStyle(fontSize: 10, fontWeight: FontWeight.w700, color: AppColors.accent)),
                ),
            ],
          ),
          const SizedBox(height: 8),
          Text(t.message, style: const TextStyle(fontSize: 13, color: AppColors.textPrimary)),
          const SizedBox(height: 8),
          Row(
            children: [
              Text(
                t.createdAt != null ? formatSimpleDate(t.createdAt!) : '',
                style: const TextStyle(fontSize: 10, color: AppColors.textSecondary),
              ),
              const Spacer(),
              if (onMarkRead != null)
                _TextAction(label: 'Mark read', color: AppColors.primary, onTap: onMarkRead!),
              const SizedBox(width: 12),
              _TextAction(
                label: t.isArchived ? 'Restore' : 'Archive',
                color: AppColors.textSecondary,
                onTap: onArchive,
              ),
              const SizedBox(width: 12),
              _TextAction(label: 'Delete', color: AppColors.error, onTap: onDelete),
            ],
          ),
        ],
      ),
    );
  }
}

class _TextAction extends StatelessWidget {
  final String label;
  final Color color;
  final VoidCallback onTap;

  const _TextAction({required this.label, required this.color, required this.onTap});

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      child: Text(
        label,
        style: TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: color),
      ),
    );
  }
}