import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import { first, RemoteError, fetchJson } from './state.mjs';

// Reviewed public asset; font bytes are never bundled into the Worker or serialized as base64.
export const CJK_FONT = Object.freeze({
  filename: 'LXGWWenKai-Regular.ttf',
  url: 'https://github.com/lxgw/LxgwWenKai/releases/download/v1.530/LXGWWenKai-Regular.ttf',
  sha256: '2d73eea94ad808999d90c0000c239a84a33b09d4bc6ab6c5b8bbf1eda8a7fc8b',
  bytes: 25928940,
  maxBytes: 32 * 1024 * 1024,
  path: '/workspace/assets/fonts/LXGWWenKai-Regular.ttf',
  licensePath: '/workspace/assets/fonts/OFL.txt',
});
export const CJK_FONT_LICENSE_BASE64 = 'Q29weXJpZ2h0IDIwMjEtMjAyNiBMWEdXIChodHRwczovL2dpdGh1Yi5jb20vbHhndy9MeGd3V2VuS2FpKSwgd2l0aCBSZXNlcnZlZCBGb250IE5hbWUgJ+mcnum5nCcsICfpnJ7ptqknLCAn6JC96Zye5a2k6bmcJywgJ+iQvemcnuWtpOm2qScgYW5kICdMWEdXJy4gW0FERElUSU9OQUwgUEVSTUlTU0lPTl0gVGhlIFJlc2VydmVkIEZvbnQgTmFtZXMgJ+mcnum5nCcsICfpnJ7ptqknLCAn6JC96Zye5a2k6bmcJywgJ+iQvemcnuWtpOm2qScgYW5kICdMWEdXJyBtYXkgY29udGludWUgdG8gYmUgdXNlZCBpbiBNb2RpZmllZCBWZXJzaW9ucyByZWNvbXBpbGVkIGZyb20gdGhlIE9yaWdpbmFsIFZlcnNpb24sIHdpdGhvdXQgbW9kaWZpY2F0aW9ucyB0byB0aGUgZm9udCBzb3VyY2UgY29kZTsgb3IgaW4gTW9kaWZpZWQgVmVyc2lvbnMgc3Vic2V0dGVkIG9yIGNvbnZlcnRlZCB0byBvdGhlciBmb3JtYXRzIChlLmcuLCBXT0ZGL1dPRkYyKSBzb2xlbHkgZm9yIHdlYiBmb250IGRlbGl2ZXJ5LCBwcm92aWRlZCBzdWNoIE1vZGlmaWVkIFZlcnNpb25zIGFyZSBub3QgbWFkZSBhdmFpbGFibGUgYXMgaW5zdGFsbGFibGUgZGVza3RvcCBmb250cyAoZS5nLiwgb24gbWFpbnN0cmVhbSBwbGF0Zm9ybXMgbGlrZSBHb29nbGUgRm9udHMsIG9yIHRoaXJkLXBhcnR5IG5vbi1jb21tZXJjaWFsIHBsYXRmb3JtcyByZWNvZ25pemVkIGJ5IHRoZSBhdXRob3IgQGx4Z3c7IG90aGVyIHdlYiBmb250IHBsYXRmb3JtcyBwbGVhc2UgY29udGFjdCB0aGUgYXV0aG9yIEBseGd3IGZvciBjb25maXJtYXRpb24pLgpDb3B5cmlnaHQgMjAyMCBUaGUgS2xlZSBQcm9qZWN0IEF1dGhvcnMgKGh0dHBzOi8vZ2l0aHViLmNvbS9mb250d29ya3MtZm9udHMvS2xlZSkKClRoaXMgRm9udCBTb2Z0d2FyZSBpcyBsaWNlbnNlZCB1bmRlciB0aGUgU0lMIE9wZW4gRm9udCBMaWNlbnNlLCBWZXJzaW9uIDEuMS4KVGhpcyBsaWNlbnNlIGlzIGNvcGllZCBiZWxvdywgYW5kIGlzIGFsc28gYXZhaWxhYmxlIHdpdGggYSBGQVEgYXQ6Cmh0dHBzOi8vb3BlbmZvbnRsaWNlbnNlLm9yZwoKCi0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tClNJTCBPUEVOIEZPTlQgTElDRU5TRSBWZXJzaW9uIDEuMSAtIDI2IEZlYnJ1YXJ5IDIwMDcKLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0KClBSRUFNQkxFClRoZSBnb2FscyBvZiB0aGUgT3BlbiBGb250IExpY2Vuc2UgKE9GTCkgYXJlIHRvIHN0aW11bGF0ZSB3b3JsZHdpZGUKZGV2ZWxvcG1lbnQgb2YgY29sbGFib3JhdGl2ZSBmb250IHByb2plY3RzLCB0byBzdXBwb3J0IHRoZSBmb250IGNyZWF0aW9uCmVmZm9ydHMgb2YgYWNhZGVtaWMgYW5kIGxpbmd1aXN0aWMgY29tbXVuaXRpZXMsIGFuZCB0byBwcm92aWRlIGEgZnJlZSBhbmQKb3BlbiBmcmFtZXdvcmsgaW4gd2hpY2ggZm9udHMgbWF5IGJlIHNoYXJlZCBhbmQgaW1wcm92ZWQgaW4gcGFydG5lcnNoaXAKd2l0aCBvdGhlcnMuCgpUaGUgT0ZMIGFsbG93cyB0aGUgbGljZW5zZWQgZm9udHMgdG8gYmUgdXNlZCwgc3R1ZGllZCwgbW9kaWZpZWQgYW5kCnJlZGlzdHJpYnV0ZWQgZnJlZWx5IGFzIGxvbmcgYXMgdGhleSBhcmUgbm90IHNvbGQgYnkgdGhlbXNlbHZlcy4gVGhlCmZvbnRzLCBpbmNsdWRpbmcgYW55IGRlcml2YXRpdmUgd29ya3MsIGNhbiBiZSBidW5kbGVkLCBlbWJlZGRlZCwgCnJlZGlzdHJpYnV0ZWQgYW5kL29yIHNvbGQgd2l0aCBhbnkgc29mdHdhcmUgcHJvdmlkZWQgdGhhdCBhbnkgcmVzZXJ2ZWQKbmFtZXMgYXJlIG5vdCB1c2VkIGJ5IGRlcml2YXRpdmUgd29ya3MuIFRoZSBmb250cyBhbmQgZGVyaXZhdGl2ZXMsCmhvd2V2ZXIsIGNhbm5vdCBiZSByZWxlYXNlZCB1bmRlciBhbnkgb3RoZXIgdHlwZSBvZiBsaWNlbnNlLiBUaGUKcmVxdWlyZW1lbnQgZm9yIGZvbnRzIHRvIHJlbWFpbiB1bmRlciB0aGlzIGxpY2Vuc2UgZG9lcyBub3QgYXBwbHkKdG8gYW55IGRvY3VtZW50IGNyZWF0ZWQgdXNpbmcgdGhlIGZvbnRzIG9yIHRoZWlyIGRlcml2YXRpdmVzLgoKREVGSU5JVElPTlMKIkZvbnQgU29mdHdhcmUiIHJlZmVycyB0byB0aGUgc2V0IG9mIGZpbGVzIHJlbGVhc2VkIGJ5IHRoZSBDb3B5cmlnaHQKSG9sZGVyKHMpIHVuZGVyIHRoaXMgbGljZW5zZSBhbmQgY2xlYXJseSBtYXJrZWQgYXMgc3VjaC4gVGhpcyBtYXkKaW5jbHVkZSBzb3VyY2UgZmlsZXMsIGJ1aWxkIHNjcmlwdHMgYW5kIGRvY3VtZW50YXRpb24uCgoiUmVzZXJ2ZWQgRm9udCBOYW1lIiByZWZlcnMgdG8gYW55IG5hbWVzIHNwZWNpZmllZCBhcyBzdWNoIGFmdGVyIHRoZQpjb3B5cmlnaHQgc3RhdGVtZW50KHMpLgoKIk9yaWdpbmFsIFZlcnNpb24iIHJlZmVycyB0byB0aGUgY29sbGVjdGlvbiBvZiBGb250IFNvZnR3YXJlIGNvbXBvbmVudHMgYXMKZGlzdHJpYnV0ZWQgYnkgdGhlIENvcHlyaWdodCBIb2xkZXIocykuCgoiTW9kaWZpZWQgVmVyc2lvbiIgcmVmZXJzIHRvIGFueSBkZXJpdmF0aXZlIG1hZGUgYnkgYWRkaW5nIHRvLCBkZWxldGluZywKb3Igc3Vic3RpdHV0aW5nIC0tIGluIHBhcnQgb3IgaW4gd2hvbGUgLS0gYW55IG9mIHRoZSBjb21wb25lbnRzIG9mIHRoZQpPcmlnaW5hbCBWZXJzaW9uLCBieSBjaGFuZ2luZyBmb3JtYXRzIG9yIGJ5IHBvcnRpbmcgdGhlIEZvbnQgU29mdHdhcmUgdG8gYQpuZXcgZW52aXJvbm1lbnQuCgoiQXV0aG9yIiByZWZlcnMgdG8gYW55IGRlc2lnbmVyLCBlbmdpbmVlciwgcHJvZ3JhbW1lciwgdGVjaG5pY2FsCndyaXRlciBvciBvdGhlciBwZXJzb24gd2hvIGNvbnRyaWJ1dGVkIHRvIHRoZSBGb250IFNvZnR3YXJlLgoKUEVSTUlTU0lPTiAmIENPTkRJVElPTlMKUGVybWlzc2lvbiBpcyBoZXJlYnkgZ3JhbnRlZCwgZnJlZSBvZiBjaGFyZ2UsIHRvIGFueSBwZXJzb24gb2J0YWluaW5nCmEgY29weSBvZiB0aGUgRm9udCBTb2Z0d2FyZSwgdG8gdXNlLCBzdHVkeSwgY29weSwgbWVyZ2UsIGVtYmVkLCBtb2RpZnksCnJlZGlzdHJpYnV0ZSwgYW5kIHNlbGwgbW9kaWZpZWQgYW5kIHVubW9kaWZpZWQgY29waWVzIG9mIHRoZSBGb250ClNvZnR3YXJlLCBzdWJqZWN0IHRvIHRoZSBmb2xsb3dpbmcgY29uZGl0aW9uczoKCjEpIE5laXRoZXIgdGhlIEZvbnQgU29mdHdhcmUgbm9yIGFueSBvZiBpdHMgaW5kaXZpZHVhbCBjb21wb25lbnRzLAppbiBPcmlnaW5hbCBvciBNb2RpZmllZCBWZXJzaW9ucywgbWF5IGJlIHNvbGQgYnkgaXRzZWxmLgoKMikgT3JpZ2luYWwgb3IgTW9kaWZpZWQgVmVyc2lvbnMgb2YgdGhlIEZvbnQgU29mdHdhcmUgbWF5IGJlIGJ1bmRsZWQsCnJlZGlzdHJpYnV0ZWQgYW5kL29yIHNvbGQgd2l0aCBhbnkgc29mdHdhcmUsIHByb3ZpZGVkIHRoYXQgZWFjaCBjb3B5CmNvbnRhaW5zIHRoZSBhYm92ZSBjb3B5cmlnaHQgbm90aWNlIGFuZCB0aGlzIGxpY2Vuc2UuIFRoZXNlIGNhbiBiZQppbmNsdWRlZCBlaXRoZXIgYXMgc3RhbmQtYWxvbmUgdGV4dCBmaWxlcywgaHVtYW4tcmVhZGFibGUgaGVhZGVycyBvcgppbiB0aGUgYXBwcm9wcmlhdGUgbWFjaGluZS1yZWFkYWJsZSBtZXRhZGF0YSBmaWVsZHMgd2l0aGluIHRleHQgb3IKYmluYXJ5IGZpbGVzIGFzIGxvbmcgYXMgdGhvc2UgZmllbGRzIGNhbiBiZSBlYXNpbHkgdmlld2VkIGJ5IHRoZSB1c2VyLgoKMykgTm8gTW9kaWZpZWQgVmVyc2lvbiBvZiB0aGUgRm9udCBTb2Z0d2FyZSBtYXkgdXNlIHRoZSBSZXNlcnZlZCBGb250Ck5hbWUocykgdW5sZXNzIGV4cGxpY2l0IHdyaXR0ZW4gcGVybWlzc2lvbiBpcyBncmFudGVkIGJ5IHRoZSBjb3JyZXNwb25kaW5nCkNvcHlyaWdodCBIb2xkZXIuIFRoaXMgcmVzdHJpY3Rpb24gb25seSBhcHBsaWVzIHRvIHRoZSBwcmltYXJ5IGZvbnQgbmFtZSBhcwpwcmVzZW50ZWQgdG8gdGhlIHVzZXJzLgoKNCkgVGhlIG5hbWUocykgb2YgdGhlIENvcHlyaWdodCBIb2xkZXIocykgb3IgdGhlIEF1dGhvcihzKSBvZiB0aGUgRm9udApTb2Z0d2FyZSBzaGFsbCBub3QgYmUgdXNlZCB0byBwcm9tb3RlLCBlbmRvcnNlIG9yIGFkdmVydGlzZSBhbnkKTW9kaWZpZWQgVmVyc2lvbiwgZXhjZXB0IHRvIGFja25vd2xlZGdlIHRoZSBjb250cmlidXRpb24ocykgb2YgdGhlCkNvcHlyaWdodCBIb2xkZXIocykgYW5kIHRoZSBBdXRob3Iocykgb3Igd2l0aCB0aGVpciBleHBsaWNpdCB3cml0dGVuCnBlcm1pc3Npb24uCgo1KSBUaGUgRm9udCBTb2Z0d2FyZSwgbW9kaWZpZWQgb3IgdW5tb2RpZmllZCwgaW4gcGFydCBvciBpbiB3aG9sZSwKbXVzdCBiZSBkaXN0cmlidXRlZCBlbnRpcmVseSB1bmRlciB0aGlzIGxpY2Vuc2UsIGFuZCBtdXN0IG5vdCBiZQpkaXN0cmlidXRlZCB1bmRlciBhbnkgb3RoZXIgbGljZW5zZS4gVGhlIHJlcXVpcmVtZW50IGZvciBmb250cyB0bwpyZW1haW4gdW5kZXIgdGhpcyBsaWNlbnNlIGRvZXMgbm90IGFwcGx5IHRvIGFueSBkb2N1bWVudCBjcmVhdGVkCnVzaW5nIHRoZSBGb250IFNvZnR3YXJlLgoKVEVSTUlOQVRJT04KVGhpcyBsaWNlbnNlIGJlY29tZXMgbnVsbCBhbmQgdm9pZCBpZiBhbnkgb2YgdGhlIGFib3ZlIGNvbmRpdGlvbnMgYXJlCm5vdCBtZXQuCgpESVNDTEFJTUVSClRIRSBGT05UIFNPRlRXQVJFIElTIFBST1ZJREVEICJBUyBJUyIsIFdJVEhPVVQgV0FSUkFOVFkgT0YgQU5ZIEtJTkQsCkVYUFJFU1MgT1IgSU1QTElFRCwgSU5DTFVESU5HIEJVVCBOT1QgTElNSVRFRCBUTyBBTlkgV0FSUkFOVElFUyBPRgpNRVJDSEFOVEFCSUxJVFksIEZJVE5FU1MgRk9SIEEgUEFSVElDVUxBUiBQVVJQT1NFIEFORCBOT05JTkZSSU5HRU1FTlQKT0YgQ09QWVJJR0hULCBQQVRFTlQsIFRSQURFTUFSSywgT1IgT1RIRVIgUklHSFQuIElOIE5PIEVWRU5UIFNIQUxMIFRIRQpDT1BZUklHSFQgSE9MREVSIEJFIExJQUJMRSBGT1IgQU5ZIENMQUlNLCBEQU1BR0VTIE9SIE9USEVSIExJQUJJTElUWSwKSU5DTFVESU5HIEFOWSBHRU5FUkFMLCBTUEVDSUFMLCBJTkRJUkVDVCwgSU5DSURFTlRBTCwgT1IgQ09OU0VRVUVOVElBTApEQU1BR0VTLCBXSEVUSEVSIElOIEFOIEFDVElPTiBPRiBDT05UUkFDVCwgVE9SVCBPUiBPVEhFUldJU0UsIEFSSVNJTkcKRlJPTSwgT1VUIE9GIFRIRSBVU0UgT1IgSU5BQklMSVRZIFRPIFVTRSBUSEUgRk9OVCBTT0ZUV0FSRSBPUiBGUk9NCk9USEVSIERFQUxJTkdTIElOIFRIRSBGT05UIFNPRlRXQVJFLgo=';
export const COMPACT_CJK_FONT = Object.freeze({
  filename: 'DroidSansFallbackFull.ttf',
  url: 'https://raw.githubusercontent.com/aosp-mirror/platform_frameworks_base/37a24f52e6be75e7f7db461e3bee465152318c99/data/fonts/DroidSansFallbackFull.ttf',
  sha256: '2392015530438bafc48edfc4aee6d9de2387f627a6134d8ab3dfcc99d21c8240',
  bytes: 4033576,
  maxBytes: 4 * 1024 * 1024,
  path: '/workspace/assets/fonts/DroidSansFallbackFull.ttf',
  licensePath: '/workspace/assets/fonts/DroidSansFallbackFull-NOTICE.txt',
});
export const COMPACT_CJK_FONT_NOTICE_BASE64 = 'CiAgIENvcHlyaWdodCAoYykgMjAwNS0yMDA4LCBUaGUgQW5kcm9pZCBPcGVuIFNvdXJjZSBQcm9qZWN0CgogICBMaWNlbnNlZCB1bmRlciB0aGUgQXBhY2hlIExpY2Vuc2UsIFZlcnNpb24gMi4wICh0aGUgIkxpY2Vuc2UiKTsKICAgeW91IG1heSBub3QgdXNlIHRoaXMgZmlsZSBleGNlcHQgaW4gY29tcGxpYW5jZSB3aXRoIHRoZSBMaWNlbnNlLgoKICAgVW5sZXNzIHJlcXVpcmVkIGJ5IGFwcGxpY2FibGUgbGF3IG9yIGFncmVlZCB0byBpbiB3cml0aW5nLCBzb2Z0d2FyZQogICBkaXN0cmlidXRlZCB1bmRlciB0aGUgTGljZW5zZSBpcyBkaXN0cmlidXRlZCBvbiBhbiAiQVMgSVMiIEJBU0lTLAogICBXSVRIT1VUIFdBUlJBTlRJRVMgT1IgQ09ORElUSU9OUyBPRiBBTlkgS0lORCwgZWl0aGVyIGV4cHJlc3Mgb3IgaW1wbGllZC4KICAgU2VlIHRoZSBMaWNlbnNlIGZvciB0aGUgc3BlY2lmaWMgbGFuZ3VhZ2UgZ292ZXJuaW5nIHBlcm1pc3Npb25zIGFuZAogICBsaW1pdGF0aW9ucyB1bmRlciB0aGUgTGljZW5zZS4KCgogICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICBBcGFjaGUgTGljZW5zZQogICAgICAgICAgICAgICAgICAgICAgICAgICBWZXJzaW9uIDIuMCwgSmFudWFyeSAyMDA0CiAgICAgICAgICAgICAgICAgICAgICAgIGh0dHA6Ly93d3cuYXBhY2hlLm9yZy9saWNlbnNlcy8KCiAgIFRFUk1TIEFORCBDT05ESVRJT05TIEZPUiBVU0UsIFJFUFJPRFVDVElPTiwgQU5EIERJU1RSSUJVVElPTgoKICAgMS4gRGVmaW5pdGlvbnMuCgogICAgICAiTGljZW5zZSIgc2hhbGwgbWVhbiB0aGUgdGVybXMgYW5kIGNvbmRpdGlvbnMgZm9yIHVzZSwgcmVwcm9kdWN0aW9uLAogICAgICBhbmQgZGlzdHJpYnV0aW9uIGFzIGRlZmluZWQgYnkgU2VjdGlvbnMgMSB0aHJvdWdoIDkgb2YgdGhpcyBkb2N1bWVudC4KCiAgICAgICJMaWNlbnNvciIgc2hhbGwgbWVhbiB0aGUgY29weXJpZ2h0IG93bmVyIG9yIGVudGl0eSBhdXRob3JpemVkIGJ5CiAgICAgIHRoZSBjb3B5cmlnaHQgb3duZXIgdGhhdCBpcyBncmFudGluZyB0aGUgTGljZW5zZS4KCiAgICAgICJMZWdhbCBFbnRpdHkiIHNoYWxsIG1lYW4gdGhlIHVuaW9uIG9mIHRoZSBhY3RpbmcgZW50aXR5IGFuZCBhbGwKICAgICAgb3RoZXIgZW50aXRpZXMgdGhhdCBjb250cm9sLCBhcmUgY29udHJvbGxlZCBieSwgb3IgYXJlIHVuZGVyIGNvbW1vbgogICAgICBjb250cm9sIHdpdGggdGhhdCBlbnRpdHkuIEZvciB0aGUgcHVycG9zZXMgb2YgdGhpcyBkZWZpbml0aW9uLAogICAgICAiY29udHJvbCIgbWVhbnMgKGkpIHRoZSBwb3dlciwgZGlyZWN0IG9yIGluZGlyZWN0LCB0byBjYXVzZSB0aGUKICAgICAgZGlyZWN0aW9uIG9yIG1hbmFnZW1lbnQgb2Ygc3VjaCBlbnRpdHksIHdoZXRoZXIgYnkgY29udHJhY3Qgb3IKICAgICAgb3RoZXJ3aXNlLCBvciAoaWkpIG93bmVyc2hpcCBvZiBmaWZ0eSBwZXJjZW50ICg1MCUpIG9yIG1vcmUgb2YgdGhlCiAgICAgIG91dHN0YW5kaW5nIHNoYXJlcywgb3IgKGlpaSkgYmVuZWZpY2lhbCBvd25lcnNoaXAgb2Ygc3VjaCBlbnRpdHkuCgogICAgICAiWW91IiAob3IgIllvdXIiKSBzaGFsbCBtZWFuIGFuIGluZGl2aWR1YWwgb3IgTGVnYWwgRW50aXR5CiAgICAgIGV4ZXJjaXNpbmcgcGVybWlzc2lvbnMgZ3JhbnRlZCBieSB0aGlzIExpY2Vuc2UuCgogICAgICAiU291cmNlIiBmb3JtIHNoYWxsIG1lYW4gdGhlIHByZWZlcnJlZCBmb3JtIGZvciBtYWtpbmcgbW9kaWZpY2F0aW9ucywKICAgICAgaW5jbHVkaW5nIGJ1dCBub3QgbGltaXRlZCB0byBzb2Z0d2FyZSBzb3VyY2UgY29kZSwgZG9jdW1lbnRhdGlvbgogICAgICBzb3VyY2UsIGFuZCBjb25maWd1cmF0aW9uIGZpbGVzLgoKICAgICAgIk9iamVjdCIgZm9ybSBzaGFsbCBtZWFuIGFueSBmb3JtIHJlc3VsdGluZyBmcm9tIG1lY2hhbmljYWwKICAgICAgdHJhbnNmb3JtYXRpb24gb3IgdHJhbnNsYXRpb24gb2YgYSBTb3VyY2UgZm9ybSwgaW5jbHVkaW5nIGJ1dAogICAgICBub3QgbGltaXRlZCB0byBjb21waWxlZCBvYmplY3QgY29kZSwgZ2VuZXJhdGVkIGRvY3VtZW50YXRpb24sCiAgICAgIGFuZCBjb252ZXJzaW9ucyB0byBvdGhlciBtZWRpYSB0eXBlcy4KCiAgICAgICJXb3JrIiBzaGFsbCBtZWFuIHRoZSB3b3JrIG9mIGF1dGhvcnNoaXAsIHdoZXRoZXIgaW4gU291cmNlIG9yCiAgICAgIE9iamVjdCBmb3JtLCBtYWRlIGF2YWlsYWJsZSB1bmRlciB0aGUgTGljZW5zZSwgYXMgaW5kaWNhdGVkIGJ5IGEKICAgICAgY29weXJpZ2h0IG5vdGljZSB0aGF0IGlzIGluY2x1ZGVkIGluIG9yIGF0dGFjaGVkIHRvIHRoZSB3b3JrCiAgICAgIChhbiBleGFtcGxlIGlzIHByb3ZpZGVkIGluIHRoZSBBcHBlbmRpeCBiZWxvdykuCgogICAgICAiRGVyaXZhdGl2ZSBXb3JrcyIgc2hhbGwgbWVhbiBhbnkgd29yaywgd2hldGhlciBpbiBTb3VyY2Ugb3IgT2JqZWN0CiAgICAgIGZvcm0sIHRoYXQgaXMgYmFzZWQgb24gKG9yIGRlcml2ZWQgZnJvbSkgdGhlIFdvcmsgYW5kIGZvciB3aGljaCB0aGUKICAgICAgZWRpdG9yaWFsIHJldmlzaW9ucywgYW5ub3RhdGlvbnMsIGVsYWJvcmF0aW9ucywgb3Igb3RoZXIgbW9kaWZpY2F0aW9ucwogICAgICByZXByZXNlbnQsIGFzIGEgd2hvbGUsIGFuIG9yaWdpbmFsIHdvcmsgb2YgYXV0aG9yc2hpcC4gRm9yIHRoZSBwdXJwb3NlcwogICAgICBvZiB0aGlzIExpY2Vuc2UsIERlcml2YXRpdmUgV29ya3Mgc2hhbGwgbm90IGluY2x1ZGUgd29ya3MgdGhhdCByZW1haW4KICAgICAgc2VwYXJhYmxlIGZyb20sIG9yIG1lcmVseSBsaW5rIChvciBiaW5kIGJ5IG5hbWUpIHRvIHRoZSBpbnRlcmZhY2VzIG9mLAogICAgICB0aGUgV29yayBhbmQgRGVyaXZhdGl2ZSBXb3JrcyB0aGVyZW9mLgoKICAgICAgIkNvbnRyaWJ1dGlvbiIgc2hhbGwgbWVhbiBhbnkgd29yayBvZiBhdXRob3JzaGlwLCBpbmNsdWRpbmcKICAgICAgdGhlIG9yaWdpbmFsIHZlcnNpb24gb2YgdGhlIFdvcmsgYW5kIGFueSBtb2RpZmljYXRpb25zIG9yIGFkZGl0aW9ucwogICAgICB0byB0aGF0IFdvcmsgb3IgRGVyaXZhdGl2ZSBXb3JrcyB0aGVyZW9mLCB0aGF0IGlzIGludGVudGlvbmFsbHkKICAgICAgc3VibWl0dGVkIHRvIExpY2Vuc29yIGZvciBpbmNsdXNpb24gaW4gdGhlIFdvcmsgYnkgdGhlIGNvcHlyaWdodCBvd25lcgogICAgICBvciBieSBhbiBpbmRpdmlkdWFsIG9yIExlZ2FsIEVudGl0eSBhdXRob3JpemVkIHRvIHN1Ym1pdCBvbiBiZWhhbGYgb2YKICAgICAgdGhlIGNvcHlyaWdodCBvd25lci4gRm9yIHRoZSBwdXJwb3NlcyBvZiB0aGlzIGRlZmluaXRpb24sICJzdWJtaXR0ZWQiCiAgICAgIG1lYW5zIGFueSBmb3JtIG9mIGVsZWN0cm9uaWMsIHZlcmJhbCwgb3Igd3JpdHRlbiBjb21tdW5pY2F0aW9uIHNlbnQKICAgICAgdG8gdGhlIExpY2Vuc29yIG9yIGl0cyByZXByZXNlbnRhdGl2ZXMsIGluY2x1ZGluZyBidXQgbm90IGxpbWl0ZWQgdG8KICAgICAgY29tbXVuaWNhdGlvbiBvbiBlbGVjdHJvbmljIG1haWxpbmcgbGlzdHMsIHNvdXJjZSBjb2RlIGNvbnRyb2wgc3lzdGVtcywKICAgICAgYW5kIGlzc3VlIHRyYWNraW5nIHN5c3RlbXMgdGhhdCBhcmUgbWFuYWdlZCBieSwgb3Igb24gYmVoYWxmIG9mLCB0aGUKICAgICAgTGljZW5zb3IgZm9yIHRoZSBwdXJwb3NlIG9mIGRpc2N1c3NpbmcgYW5kIGltcHJvdmluZyB0aGUgV29yaywgYnV0CiAgICAgIGV4Y2x1ZGluZyBjb21tdW5pY2F0aW9uIHRoYXQgaXMgY29uc3BpY3VvdXNseSBtYXJrZWQgb3Igb3RoZXJ3aXNlCiAgICAgIGRlc2lnbmF0ZWQgaW4gd3JpdGluZyBieSB0aGUgY29weXJpZ2h0IG93bmVyIGFzICJOb3QgYSBDb250cmlidXRpb24uIgoKICAgICAgIkNvbnRyaWJ1dG9yIiBzaGFsbCBtZWFuIExpY2Vuc29yIGFuZCBhbnkgaW5kaXZpZHVhbCBvciBMZWdhbCBFbnRpdHkKICAgICAgb24gYmVoYWxmIG9mIHdob20gYSBDb250cmlidXRpb24gaGFzIGJlZW4gcmVjZWl2ZWQgYnkgTGljZW5zb3IgYW5kCiAgICAgIHN1YnNlcXVlbnRseSBpbmNvcnBvcmF0ZWQgd2l0aGluIHRoZSBXb3JrLgoKICAgMi4gR3JhbnQgb2YgQ29weXJpZ2h0IExpY2Vuc2UuIFN1YmplY3QgdG8gdGhlIHRlcm1zIGFuZCBjb25kaXRpb25zIG9mCiAgICAgIHRoaXMgTGljZW5zZSwgZWFjaCBDb250cmlidXRvciBoZXJlYnkgZ3JhbnRzIHRvIFlvdSBhIHBlcnBldHVhbCwKICAgICAgd29ybGR3aWRlLCBub24tZXhjbHVzaXZlLCBuby1jaGFyZ2UsIHJveWFsdHktZnJlZSwgaXJyZXZvY2FibGUKICAgICAgY29weXJpZ2h0IGxpY2Vuc2UgdG8gcmVwcm9kdWNlLCBwcmVwYXJlIERlcml2YXRpdmUgV29ya3Mgb2YsCiAgICAgIHB1YmxpY2x5IGRpc3BsYXksIHB1YmxpY2x5IHBlcmZvcm0sIHN1YmxpY2Vuc2UsIGFuZCBkaXN0cmlidXRlIHRoZQogICAgICBXb3JrIGFuZCBzdWNoIERlcml2YXRpdmUgV29ya3MgaW4gU291cmNlIG9yIE9iamVjdCBmb3JtLgoKICAgMy4gR3JhbnQgb2YgUGF0ZW50IExpY2Vuc2UuIFN1YmplY3QgdG8gdGhlIHRlcm1zIGFuZCBjb25kaXRpb25zIG9mCiAgICAgIHRoaXMgTGljZW5zZSwgZWFjaCBDb250cmlidXRvciBoZXJlYnkgZ3JhbnRzIHRvIFlvdSBhIHBlcnBldHVhbCwKICAgICAgd29ybGR3aWRlLCBub24tZXhjbHVzaXZlLCBuby1jaGFyZ2UsIHJveWFsdHktZnJlZSwgaXJyZXZvY2FibGUKICAgICAgKGV4Y2VwdCBhcyBzdGF0ZWQgaW4gdGhpcyBzZWN0aW9uKSBwYXRlbnQgbGljZW5zZSB0byBtYWtlLCBoYXZlIG1hZGUsCiAgICAgIHVzZSwgb2ZmZXIgdG8gc2VsbCwgc2VsbCwgaW1wb3J0LCBhbmQgb3RoZXJ3aXNlIHRyYW5zZmVyIHRoZSBXb3JrLAogICAgICB3aGVyZSBzdWNoIGxpY2Vuc2UgYXBwbGllcyBvbmx5IHRvIHRob3NlIHBhdGVudCBjbGFpbXMgbGljZW5zYWJsZQogICAgICBieSBzdWNoIENvbnRyaWJ1dG9yIHRoYXQgYXJlIG5lY2Vzc2FyaWx5IGluZnJpbmdlZCBieSB0aGVpcgogICAgICBDb250cmlidXRpb24ocykgYWxvbmUgb3IgYnkgY29tYmluYXRpb24gb2YgdGhlaXIgQ29udHJpYnV0aW9uKHMpCiAgICAgIHdpdGggdGhlIFdvcmsgdG8gd2hpY2ggc3VjaCBDb250cmlidXRpb24ocykgd2FzIHN1Ym1pdHRlZC4gSWYgWW91CiAgICAgIGluc3RpdHV0ZSBwYXRlbnQgbGl0aWdhdGlvbiBhZ2FpbnN0IGFueSBlbnRpdHkgKGluY2x1ZGluZyBhCiAgICAgIGNyb3NzLWNsYWltIG9yIGNvdW50ZXJjbGFpbSBpbiBhIGxhd3N1aXQpIGFsbGVnaW5nIHRoYXQgdGhlIFdvcmsKICAgICAgb3IgYSBDb250cmlidXRpb24gaW5jb3Jwb3JhdGVkIHdpdGhpbiB0aGUgV29yayBjb25zdGl0dXRlcyBkaXJlY3QKICAgICAgb3IgY29udHJpYnV0b3J5IHBhdGVudCBpbmZyaW5nZW1lbnQsIHRoZW4gYW55IHBhdGVudCBsaWNlbnNlcwogICAgICBncmFudGVkIHRvIFlvdSB1bmRlciB0aGlzIExpY2Vuc2UgZm9yIHRoYXQgV29yayBzaGFsbCB0ZXJtaW5hdGUKICAgICAgYXMgb2YgdGhlIGRhdGUgc3VjaCBsaXRpZ2F0aW9uIGlzIGZpbGVkLgoKICAgNC4gUmVkaXN0cmlidXRpb24uIFlvdSBtYXkgcmVwcm9kdWNlIGFuZCBkaXN0cmlidXRlIGNvcGllcyBvZiB0aGUKICAgICAgV29yayBvciBEZXJpdmF0aXZlIFdvcmtzIHRoZXJlb2YgaW4gYW55IG1lZGl1bSwgd2l0aCBvciB3aXRob3V0CiAgICAgIG1vZGlmaWNhdGlvbnMsIGFuZCBpbiBTb3VyY2Ugb3IgT2JqZWN0IGZvcm0sIHByb3ZpZGVkIHRoYXQgWW91CiAgICAgIG1lZXQgdGhlIGZvbGxvd2luZyBjb25kaXRpb25zOgoKICAgICAgKGEpIFlvdSBtdXN0IGdpdmUgYW55IG90aGVyIHJlY2lwaWVudHMgb2YgdGhlIFdvcmsgb3IKICAgICAgICAgIERlcml2YXRpdmUgV29ya3MgYSBjb3B5IG9mIHRoaXMgTGljZW5zZTsgYW5kCgogICAgICAoYikgWW91IG11c3QgY2F1c2UgYW55IG1vZGlmaWVkIGZpbGVzIHRvIGNhcnJ5IHByb21pbmVudCBub3RpY2VzCiAgICAgICAgICBzdGF0aW5nIHRoYXQgWW91IGNoYW5nZWQgdGhlIGZpbGVzOyBhbmQKCiAgICAgIChjKSBZb3UgbXVzdCByZXRhaW4sIGluIHRoZSBTb3VyY2UgZm9ybSBvZiBhbnkgRGVyaXZhdGl2ZSBXb3JrcwogICAgICAgICAgdGhhdCBZb3UgZGlzdHJpYnV0ZSwgYWxsIGNvcHlyaWdodCwgcGF0ZW50LCB0cmFkZW1hcmssIGFuZAogICAgICAgICAgYXR0cmlidXRpb24gbm90aWNlcyBmcm9tIHRoZSBTb3VyY2UgZm9ybSBvZiB0aGUgV29yaywKICAgICAgICAgIGV4Y2x1ZGluZyB0aG9zZSBub3RpY2VzIHRoYXQgZG8gbm90IHBlcnRhaW4gdG8gYW55IHBhcnQgb2YKICAgICAgICAgIHRoZSBEZXJpdmF0aXZlIFdvcmtzOyBhbmQKCiAgICAgIChkKSBJZiB0aGUgV29yayBpbmNsdWRlcyBhICJOT1RJQ0UiIHRleHQgZmlsZSBhcyBwYXJ0IG9mIGl0cwogICAgICAgICAgZGlzdHJpYnV0aW9uLCB0aGVuIGFueSBEZXJpdmF0aXZlIFdvcmtzIHRoYXQgWW91IGRpc3RyaWJ1dGUgbXVzdAogICAgICAgICAgaW5jbHVkZSBhIHJlYWRhYmxlIGNvcHkgb2YgdGhlIGF0dHJpYnV0aW9uIG5vdGljZXMgY29udGFpbmVkCiAgICAgICAgICB3aXRoaW4gc3VjaCBOT1RJQ0UgZmlsZSwgZXhjbHVkaW5nIHRob3NlIG5vdGljZXMgdGhhdCBkbyBub3QKICAgICAgICAgIHBlcnRhaW4gdG8gYW55IHBhcnQgb2YgdGhlIERlcml2YXRpdmUgV29ya3MsIGluIGF0IGxlYXN0IG9uZQogICAgICAgICAgb2YgdGhlIGZvbGxvd2luZyBwbGFjZXM6IHdpdGhpbiBhIE5PVElDRSB0ZXh0IGZpbGUgZGlzdHJpYnV0ZWQKICAgICAgICAgIGFzIHBhcnQgb2YgdGhlIERlcml2YXRpdmUgV29ya3M7IHdpdGhpbiB0aGUgU291cmNlIGZvcm0gb3IKICAgICAgICAgIGRvY3VtZW50YXRpb24sIGlmIHByb3ZpZGVkIGFsb25nIHdpdGggdGhlIERlcml2YXRpdmUgV29ya3M7IG9yLAogICAgICAgICAgd2l0aGluIGEgZGlzcGxheSBnZW5lcmF0ZWQgYnkgdGhlIERlcml2YXRpdmUgV29ya3MsIGlmIGFuZAogICAgICAgICAgd2hlcmV2ZXIgc3VjaCB0aGlyZC1wYXJ0eSBub3RpY2VzIG5vcm1hbGx5IGFwcGVhci4gVGhlIGNvbnRlbnRzCiAgICAgICAgICBvZiB0aGUgTk9USUNFIGZpbGUgYXJlIGZvciBpbmZvcm1hdGlvbmFsIHB1cnBvc2VzIG9ubHkgYW5kCiAgICAgICAgICBkbyBub3QgbW9kaWZ5IHRoZSBMaWNlbnNlLiBZb3UgbWF5IGFkZCBZb3VyIG93biBhdHRyaWJ1dGlvbgogICAgICAgICAgbm90aWNlcyB3aXRoaW4gRGVyaXZhdGl2ZSBXb3JrcyB0aGF0IFlvdSBkaXN0cmlidXRlLCBhbG9uZ3NpZGUKICAgICAgICAgIG9yIGFzIGFuIGFkZGVuZHVtIHRvIHRoZSBOT1RJQ0UgdGV4dCBmcm9tIHRoZSBXb3JrLCBwcm92aWRlZAogICAgICAgICAgdGhhdCBzdWNoIGFkZGl0aW9uYWwgYXR0cmlidXRpb24gbm90aWNlcyBjYW5ub3QgYmUgY29uc3RydWVkCiAgICAgICAgICBhcyBtb2RpZnlpbmcgdGhlIExpY2Vuc2UuCgogICAgICBZb3UgbWF5IGFkZCBZb3VyIG93biBjb3B5cmlnaHQgc3RhdGVtZW50IHRvIFlvdXIgbW9kaWZpY2F0aW9ucyBhbmQKICAgICAgbWF5IHByb3ZpZGUgYWRkaXRpb25hbCBvciBkaWZmZXJlbnQgbGljZW5zZSB0ZXJtcyBhbmQgY29uZGl0aW9ucwogICAgICBmb3IgdXNlLCByZXByb2R1Y3Rpb24sIG9yIGRpc3RyaWJ1dGlvbiBvZiBZb3VyIG1vZGlmaWNhdGlvbnMsIG9yCiAgICAgIGZvciBhbnkgc3VjaCBEZXJpdmF0aXZlIFdvcmtzIGFzIGEgd2hvbGUsIHByb3ZpZGVkIFlvdXIgdXNlLAogICAgICByZXByb2R1Y3Rpb24sIGFuZCBkaXN0cmlidXRpb24gb2YgdGhlIFdvcmsgb3RoZXJ3aXNlIGNvbXBsaWVzIHdpdGgKICAgICAgdGhlIGNvbmRpdGlvbnMgc3RhdGVkIGluIHRoaXMgTGljZW5zZS4KCiAgIDUuIFN1Ym1pc3Npb24gb2YgQ29udHJpYnV0aW9ucy4gVW5sZXNzIFlvdSBleHBsaWNpdGx5IHN0YXRlIG90aGVyd2lzZSwKICAgICAgYW55IENvbnRyaWJ1dGlvbiBpbnRlbnRpb25hbGx5IHN1Ym1pdHRlZCBmb3IgaW5jbHVzaW9uIGluIHRoZSBXb3JrCiAgICAgIGJ5IFlvdSB0byB0aGUgTGljZW5zb3Igc2hhbGwgYmUgdW5kZXIgdGhlIHRlcm1zIGFuZCBjb25kaXRpb25zIG9mCiAgICAgIHRoaXMgTGljZW5zZSwgd2l0aG91dCBhbnkgYWRkaXRpb25hbCB0ZXJtcyBvciBjb25kaXRpb25zLgogICAgICBOb3R3aXRoc3RhbmRpbmcgdGhlIGFib3ZlLCBub3RoaW5nIGhlcmVpbiBzaGFsbCBzdXBlcnNlZGUgb3IgbW9kaWZ5CiAgICAgIHRoZSB0ZXJtcyBvZiBhbnkgc2VwYXJhdGUgbGljZW5zZSBhZ3JlZW1lbnQgeW91IG1heSBoYXZlIGV4ZWN1dGVkCiAgICAgIHdpdGggTGljZW5zb3IgcmVnYXJkaW5nIHN1Y2ggQ29udHJpYnV0aW9ucy4KCiAgIDYuIFRyYWRlbWFya3MuIFRoaXMgTGljZW5zZSBkb2VzIG5vdCBncmFudCBwZXJtaXNzaW9uIHRvIHVzZSB0aGUgdHJhZGUKICAgICAgbmFtZXMsIHRyYWRlbWFya3MsIHNlcnZpY2UgbWFya3MsIG9yIHByb2R1Y3QgbmFtZXMgb2YgdGhlIExpY2Vuc29yLAogICAgICBleGNlcHQgYXMgcmVxdWlyZWQgZm9yIHJlYXNvbmFibGUgYW5kIGN1c3RvbWFyeSB1c2UgaW4gZGVzY3JpYmluZyB0aGUKICAgICAgb3JpZ2luIG9mIHRoZSBXb3JrIGFuZCByZXByb2R1Y2luZyB0aGUgY29udGVudCBvZiB0aGUgTk9USUNFIGZpbGUuCgogICA3LiBEaXNjbGFpbWVyIG9mIFdhcnJhbnR5LiBVbmxlc3MgcmVxdWlyZWQgYnkgYXBwbGljYWJsZSBsYXcgb3IKICAgICAgYWdyZWVkIHRvIGluIHdyaXRpbmcsIExpY2Vuc29yIHByb3ZpZGVzIHRoZSBXb3JrIChhbmQgZWFjaAogICAgICBDb250cmlidXRvciBwcm92aWRlcyBpdHMgQ29udHJpYnV0aW9ucykgb24gYW4gIkFTIElTIiBCQVNJUywKICAgICAgV0lUSE9VVCBXQVJSQU5USUVTIE9SIENPTkRJVElPTlMgT0YgQU5ZIEtJTkQsIGVpdGhlciBleHByZXNzIG9yCiAgICAgIGltcGxpZWQsIGluY2x1ZGluZywgd2l0aG91dCBsaW1pdGF0aW9uLCBhbnkgd2FycmFudGllcyBvciBjb25kaXRpb25zCiAgICAgIG9mIFRJVExFLCBOT04tSU5GUklOR0VNRU5ULCBNRVJDSEFOVEFCSUxJVFksIG9yIEZJVE5FU1MgRk9SIEEKICAgICAgUEFSVElDVUxBUiBQVVJQT1NFLiBZb3UgYXJlIHNvbGVseSByZXNwb25zaWJsZSBmb3IgZGV0ZXJtaW5pbmcgdGhlCiAgICAgIGFwcHJvcHJpYXRlbmVzcyBvZiB1c2luZyBvciByZWRpc3RyaWJ1dGluZyB0aGUgV29yayBhbmQgYXNzdW1lIGFueQogICAgICByaXNrcyBhc3NvY2lhdGVkIHdpdGggWW91ciBleGVyY2lzZSBvZiBwZXJtaXNzaW9ucyB1bmRlciB0aGlzIExpY2Vuc2UuCgogICA4LiBMaW1pdGF0aW9uIG9mIExpYWJpbGl0eS4gSW4gbm8gZXZlbnQgYW5kIHVuZGVyIG5vIGxlZ2FsIHRoZW9yeSwKICAgICAgd2hldGhlciBpbiB0b3J0IChpbmNsdWRpbmcgbmVnbGlnZW5jZSksIGNvbnRyYWN0LCBvciBvdGhlcndpc2UsCiAgICAgIHVubGVzcyByZXF1aXJlZCBieSBhcHBsaWNhYmxlIGxhdyAoc3VjaCBhcyBkZWxpYmVyYXRlIGFuZCBncm9zc2x5CiAgICAgIG5lZ2xpZ2VudCBhY3RzKSBvciBhZ3JlZWQgdG8gaW4gd3JpdGluZywgc2hhbGwgYW55IENvbnRyaWJ1dG9yIGJlCiAgICAgIGxpYWJsZSB0byBZb3UgZm9yIGRhbWFnZXMsIGluY2x1ZGluZyBhbnkgZGlyZWN0LCBpbmRpcmVjdCwgc3BlY2lhbCwKICAgICAgaW5jaWRlbnRhbCwgb3IgY29uc2VxdWVudGlhbCBkYW1hZ2VzIG9mIGFueSBjaGFyYWN0ZXIgYXJpc2luZyBhcyBhCiAgICAgIHJlc3VsdCBvZiB0aGlzIExpY2Vuc2Ugb3Igb3V0IG9mIHRoZSB1c2Ugb3IgaW5hYmlsaXR5IHRvIHVzZSB0aGUKICAgICAgV29yayAoaW5jbHVkaW5nIGJ1dCBub3QgbGltaXRlZCB0byBkYW1hZ2VzIGZvciBsb3NzIG9mIGdvb2R3aWxsLAogICAgICB3b3JrIHN0b3BwYWdlLCBjb21wdXRlciBmYWlsdXJlIG9yIG1hbGZ1bmN0aW9uLCBvciBhbnkgYW5kIGFsbAogICAgICBvdGhlciBjb21tZXJjaWFsIGRhbWFnZXMgb3IgbG9zc2VzKSwgZXZlbiBpZiBzdWNoIENvbnRyaWJ1dG9yCiAgICAgIGhhcyBiZWVuIGFkdmlzZWQgb2YgdGhlIHBvc3NpYmlsaXR5IG9mIHN1Y2ggZGFtYWdlcy4KCiAgIDkuIEFjY2VwdGluZyBXYXJyYW50eSBvciBBZGRpdGlvbmFsIExpYWJpbGl0eS4gV2hpbGUgcmVkaXN0cmlidXRpbmcKICAgICAgdGhlIFdvcmsgb3IgRGVyaXZhdGl2ZSBXb3JrcyB0aGVyZW9mLCBZb3UgbWF5IGNob29zZSB0byBvZmZlciwKICAgICAgYW5kIGNoYXJnZSBhIGZlZSBmb3IsIGFjY2VwdGFuY2Ugb2Ygc3VwcG9ydCwgd2FycmFudHksIGluZGVtbml0eSwKICAgICAgb3Igb3RoZXIgbGlhYmlsaXR5IG9ibGlnYXRpb25zIGFuZC9vciByaWdodHMgY29uc2lzdGVudCB3aXRoIHRoaXMKICAgICAgTGljZW5zZS4gSG93ZXZlciwgaW4gYWNjZXB0aW5nIHN1Y2ggb2JsaWdhdGlvbnMsIFlvdSBtYXkgYWN0IG9ubHkKICAgICAgb24gWW91ciBvd24gYmVoYWxmIGFuZCBvbiBZb3VyIHNvbGUgcmVzcG9uc2liaWxpdHksIG5vdCBvbiBiZWhhbGYKICAgICAgb2YgYW55IG90aGVyIENvbnRyaWJ1dG9yLCBhbmQgb25seSBpZiBZb3UgYWdyZWUgdG8gaW5kZW1uaWZ5LAogICAgICBkZWZlbmQsIGFuZCBob2xkIGVhY2ggQ29udHJpYnV0b3IgaGFybWxlc3MgZm9yIGFueSBsaWFiaWxpdHkKICAgICAgaW5jdXJyZWQgYnksIG9yIGNsYWltcyBhc3NlcnRlZCBhZ2FpbnN0LCBzdWNoIENvbnRyaWJ1dG9yIGJ5IHJlYXNvbgogICAgICBvZiB5b3VyIGFjY2VwdGluZyBhbnkgc3VjaCB3YXJyYW50eSBvciBhZGRpdGlvbmFsIGxpYWJpbGl0eS4KCiAgIEVORCBPRiBURVJNUyBBTkQgQ09ORElUSU9OUwoK';
const API = 'https://api.openai.com/v1';
const TEXT = 'Register reviewed QQbot CJK font';
const MULTIPART_TEXT = 'Register reviewed QQbot CJK font multipart';
const COMPACT_TEXT = 'Register reviewed QQbot compact CJK font';
const WINDOW = 24_000;
const FILE_ID = /^file[-_][A-Za-z0-9_-]{1,240}$/;
const RESOURCE_ID = /^[A-Za-z0-9_-]{1,256}$/;
const PART_BYTES = 4 * 1024 * 1024;
const HOSTS = new Set(['github.com', 'release-assets.githubusercontent.com']);
const fail = code => { throw new RemoteError(code); };
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const codeOf = error => /^[A-Za-z0-9_]{1,80}$/.test(error?.code || '') ? error.code : 'font_operation_failed';

export function selectWorkspaceCjkFont(assetName) {
  if (assetName === undefined) return CJK_FONT;
  if (assetName === 'droid-fallback-v1') return COMPACT_CJK_FONT;
  fail('workspace_font_configuration_invalid');
}

function reviewedAsset(asset, expected) {
  if (asset?.url !== expected.url || asset?.filename !== expected.filename || asset?.path !== expected.path
    || !/^[a-f0-9]{64}$/.test(asset.sha256 || '') || !Number.isSafeInteger(asset.bytes) || asset.bytes < 12
    || !Number.isSafeInteger(asset.maxBytes) || asset.maxBytes > expected.maxBytes || asset.bytes > asset.maxBytes) fail('font_asset_invalid');
  return { filename: asset.filename, url: asset.url, sha256: asset.sha256, bytes: asset.bytes, maxBytes: asset.maxBytes, path: asset.path };
}

function privateHeaders(c, supplied) {
  const headers = new Headers(supplied);
  if (!c.env?.OPENAI_API_KEY || !c.env.OPENAI_PROJECT_ID
    || headers.get('authorization') !== `Bearer ${c.env.OPENAI_API_KEY}`
    || headers.get('openai-project') !== c.env.OPENAI_PROJECT_ID
    || c.env.OPENAI_API_KEY === c.env.OPENAI_PUBLIC_API_KEY
    || c.env.OPENAI_PROJECT_ID === c.env.OPENAI_PUBLIC_PROJECT_ID) fail('font_private_headers_invalid');
  const result = { Authorization: headers.get('authorization'), 'OpenAI-Project': headers.get('openai-project') };
  if (headers.has('openai-organization')) {
    if (headers.get('openai-organization') !== c.env.OPENAI_ORG_ID) fail('font_private_headers_invalid');
    result['OpenAI-Organization'] = headers.get('openai-organization');
  }
  return result;
}

async function current(c, task) {
  const row = await first(c, `SELECT t.*,s.owner_openid AS current_owner,s.epoch AS current_epoch,s.kind AS current_kind,s.halted
    FROM tasks t JOIN sessions s ON s.id=1 WHERE t.id=?`, [task.id]);
  if (!row || row.event_key !== `acceptance-font-setup:${row.id}` || ![TEXT, MULTIPART_TEXT, COMPACT_TEXT].includes(row.input_text)
    || row.input_text !== task.input_text
    || row.response_id !== null) fail('font_setup_task_invalid');
  if (row.current_kind !== 'private' || row.owner_openid !== row.current_owner) fail('font_setup_admin_required');
  if (row.lease_token !== task.lease_token || row.lease_until <= c.now()
    || row.owner_openid !== task.owner_openid || row.epoch !== task.epoch) fail('font_setup_lease_lost');
  if (!row.active || row.cancel_requested || row.owner_openid !== row.current_owner || row.epoch !== row.current_epoch || row.halted) fail('font_setup_cancelled');
  return row;
}

async function transition(c, task, before, snapshot, state, errorCode = null) {
  return first(c, `UPDATE tasks SET request_json=?,state=?,error_code=?,updated_at=?
    WHERE id=? AND request_json IS ? AND state=? AND lease_token=? AND lease_until>? AND active=1 AND cancel_requested=0
      AND response_id IS NULL AND event_key='acceptance-font-setup:'||id AND input_text=?
      AND owner_openid=? AND epoch=? AND EXISTS(SELECT 1 FROM sessions s WHERE s.id=1 AND s.kind='private' AND s.halted=0
        AND s.owner_openid=tasks.owner_openid AND s.epoch=tasks.epoch) RETURNING *`,
  [JSON.stringify(snapshot), state, errorCode, c.now(), task.id, before.request_json, before.state, task.lease_token, c.now(), task.input_text, task.owner_openid, task.epoch]);
}

function snapshotOf(row, asset, projectId) {
  let saved;
  try { saved = JSON.parse(row.request_json); } catch { fail('font_snapshot_invalid'); }
  const multipart = row.input_text === MULTIPART_TEXT;
  if (saved?.kind !== 'qqbot_cjk_font_setup' || saved.version !== (multipart ? 2 : 1) || saved.projectId !== projectId
    || JSON.stringify(saved.asset) !== JSON.stringify(asset)
    || !['planned','uploading','unknown','verify','ready','failed', ...(multipart ? ['creating_upload','parts','uploading_part','completing_upload'] : [])].includes(saved.stage)
    || (saved.fileId != null && !FILE_ID.test(saved.fileId))
    || (saved.recoverReadOnly !== undefined && typeof saved.recoverReadOnly !== 'boolean')) fail('font_snapshot_invalid');
  if (multipart && (saved.uploadMode !== 'multipart' || saved.partBytes !== PART_BYTES
    || !Array.isArray(saved.partIds) || saved.partIds.some(id => !RESOURCE_ID.test(id))
    || new Set(saved.partIds).size !== saved.partIds.length || saved.partIds.length > 7
    || saved.nextPart !== saved.partIds.length || Math.ceil(asset.bytes / PART_BYTES) > 7
    || (saved.uploadId != null && !RESOURCE_ID.test(saved.uploadId))
    || (saved.uploadCreatedAt !== undefined && (!Number.isSafeInteger(saved.uploadCreatedAt) || saved.uploadCreatedAt <= 0))
    || (saved.md5 != null && !/^[a-f0-9]{32}$/.test(saved.md5)))) fail('font_snapshot_invalid');
  return saved;
}

function outcome(snapshot, errorCode = null) {
  const state = snapshot.stage === 'ready' ? 'ready' : snapshot.stage === 'unknown' ? 'upload_unknown'
    : snapshot.stage === 'failed' ? 'failed' : 'pending';
  return { state, ...(snapshot.fileId ? { fileId: snapshot.fileId } : {}), filename: snapshot.asset.filename,
    sha256: snapshot.asset.sha256, bytes: snapshot.asset.bytes, path: snapshot.asset.path,
    ...(snapshot.stage === 'ready' ? { expiresAt: null } : {}),
    ...(snapshot.version === 2 ? { uploadMode: 'multipart', ...(snapshot.uploadId ? { uploadId: snapshot.uploadId } : {}),
      partsCompleted: snapshot.partIds.length, totalParts: Math.ceil(snapshot.asset.bytes / PART_BYTES) } : {}),
    ...(errorCode ? { errorCode } : {}) };
}

function checkedUrl(value, asset) {
  let url;
  try { url = new URL(value); } catch { fail('font_redirect_rejected'); }
  if (url.protocol !== 'https:' || url.username || url.password || url.port
    || (asset.url === COMPACT_CJK_FONT.url ? url.toString() !== COMPACT_CJK_FONT.url : !HOSTS.has(url.hostname))) fail('font_redirect_rejected');
  return url.toString();
}

function cancelQuietly(stream) {
  try { void stream?.cancel().catch(() => {}); } catch { /* Cleanup cannot extend the setup deadline. */ }
}

async function readFontBody(c, response, asset, signal, maximumTime = 18_000, exactDeclaredSize = true) {
  const declared = response.headers.get('content-length');
  if (declared && (!/^\d+$/.test(declared) || Number(declared) > asset.maxBytes
    || (exactDeclaredSize && Number(declared) !== asset.bytes))) {
    cancelQuietly(response.body); fail('font_size_mismatch');
  }
  if (!response.body) fail('font_download_empty');
  const bodyTime = Math.min(maximumTime, c.deadline - c.now() - 500);
  if (bodyTime <= 0 || signal.aborted) { cancelQuietly(response.body); fail('font_download_deferred'); }
  // Exactly one retained font buffer; no chunk array, concatenation copy, or base64.
  const bytes = Buffer.allocUnsafe(asset.bytes); const reader = response.body.getReader(); let offset = 0;
  let timer, onAbort;
  const interrupted = new Promise((_, reject) => {
    onAbort = () => { reject(new RemoteError('font_download_failed')); cancelQuietly(reader); };
    timer = setTimeout(onAbort, Math.max(1, bodyTime));
    signal.addEventListener('abort', onAbort, { once: true });
  });
  try {
    for (;;) {
      const { value, done } = await Promise.race([interrupted, reader.read()]); if (done) break;
      if (offset + value.length > asset.bytes) { cancelQuietly(reader); fail('font_size_mismatch'); }
      bytes.set(value, offset); offset += value.length;
    }
  } catch (error) { if (error instanceof RemoteError) throw error; fail('font_download_failed'); }
  finally { clearTimeout(timer); signal.removeEventListener('abort', onAbort); reader.releaseLock(); }
  if (offset !== asset.bytes) fail('font_size_mismatch');
  return bytes;
}

async function downloadFont(c, asset) {
  let url = asset.url;
  for (let redirects = 0; redirects <= 2; redirects++) {
    const remaining = c.deadline - c.now() - 500;
    if (remaining < 2500) fail('font_download_deferred');
    let response;
    const signal = AbortSignal.timeout(Math.floor(Math.min(18_000, remaining)));
    try {
      // No caller headers, cookies, tokens, or OpenAI credentials on public asset requests.
      response = await c.fetch(checkedUrl(url, asset), { redirect: 'manual', signal });
    } catch { fail('font_download_failed'); }
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get('location'); cancelQuietly(response.body);
      if (!location || redirects === 2) fail('font_redirect_rejected');
      url = checkedUrl(new URL(location, url).toString(), asset); continue;
    }
    if (!response.ok) { cancelQuietly(response.body); fail('font_download_failed'); }
    return readFontBody(c, response, asset, signal);
  }
  fail('font_redirect_rejected');
}

function validateFont(bytes, asset) {
  if (digest(bytes) !== asset.sha256) fail('font_sha256_mismatch');
  if (bytes.length < 12 || bytes.readUInt32BE(0) !== 0x00010000) fail('font_not_static_truetype');
  const count = bytes.readUInt16BE(4);
  if (!count || count > 128 || 12 + count * 16 > bytes.length) fail('font_not_static_truetype');
  const tags = new Set();
  for (let index = 0; index < count; index++) {
    const base = 12 + index * 16, tag = bytes.toString('ascii', base, base + 4);
    const offset = bytes.readUInt32BE(base + 8), length = bytes.readUInt32BE(base + 12);
    if (offset > bytes.length || length > bytes.length - offset) fail('font_not_static_truetype');
    tags.add(tag);
  }
  if (tags.has('fvar') || !['glyf','loca','cmap','head','name'].every(tag => tags.has(tag))) fail('font_not_static_truetype');
}

async function verifyFile(c, task, row, snapshot, headers) {
  if (c.deadline - c.now() < 1500) return outcome(snapshot);
  try {
    const metadata = await fetchJson(c, `${API}/files/${encodeURIComponent(snapshot.fileId)}`, { headers });
    if (metadata?.id !== snapshot.fileId || metadata.object !== 'file' || metadata.filename !== snapshot.asset.filename
      || metadata.purpose !== 'user_data' || metadata.status === 'error'
      || metadata.expires_at != null || (metadata.bytes != null && metadata.bytes !== snapshot.asset.bytes)) fail('font_file_metadata_mismatch');
    if (metadata.bytes == null) return outcome(snapshot, 'font_file_metadata_pending');
    const ready = { ...snapshot, stage: 'ready', verifiedAt: c.now() };
    const saved = await transition(c, task, row, ready, 'font_ready');
    if (!saved) return { state: 'pending', errorCode: 'font_setup_state_changed' };
    return outcome(ready);
  } catch (error) {
    const errorCode = codeOf(error);
    const permanent = errorCode === 'font_file_metadata_mismatch' || [400, 401, 403, 410].includes(error.status);
    const next = permanent ? { ...snapshot, stage: 'failed' } : snapshot;
    await transition(c, task, row, next, permanent ? 'font_failed' : 'font_verifying', errorCode);
    return outcome(next, errorCode);
  }
}

async function recoverReadOnly(c, task, row, snapshot, headers) {
  // Multipart POST timestamps advance for every part and completion. A File can
  // retain the Upload's creation time; older v2 snapshots use the trusted DB row.
  const timestamp = snapshot.version === 2 ? row.created_at : snapshot.postStartedAt;
  let startedAt = Number.isSafeInteger(timestamp) && timestamp > 0 ? Math.floor(timestamp / 1000) : null;
  if (snapshot.version === 2 && snapshot.uploadCreatedAt !== undefined) startedAt = snapshot.uploadCreatedAt;
  if (!Number.isSafeInteger(startedAt) || startedAt <= 0) return outcome(snapshot, 'font_recovery_timestamp_invalid');
  const earliest = startedAt - 60;
  const latest = Math.floor(c.now() / 1000) + 60;
  const withinWindow = file => Number.isSafeInteger(file?.created_at) && file.created_at >= earliest && file.created_at <= latest;
  const matches = file => FILE_ID.test(file?.id || '') && file.object === 'file' && file.purpose === 'user_data'
    && file.filename === snapshot.asset.filename && file.bytes === snapshot.asset.bytes
    && withinWindow(file);
  let recoveryDiagnostics;
  try {
    const listing = await fetchJson(c, `${API}/files?purpose=user_data&order=desc&limit=100`, { headers });
    if (!Array.isArray(listing?.data) || typeof listing.has_more !== 'boolean' || listing.data.length > 100) fail('font_recovery_list_invalid');
    const sameFilename = listing.data.filter(file => file?.filename === snapshot.asset.filename);
    const timestamps = sameFilename.map(file => file.created_at).filter(Number.isSafeInteger);
    const candidates = listing.data.filter(matches);
    recoveryDiagnostics = { searchCreatedAtMin: earliest, searchCreatedAtMax: latest,
      listedFileCount: listing.data.length, sameFilenameCount: sameFilename.length,
      sameFilenameInWindowCount: sameFilename.filter(withinWindow).length, matchingFileCount: candidates.length,
      sameFilenameMinCreatedAt: timestamps.length ? Math.min(...timestamps) : null,
      sameFilenameMaxCreatedAt: timestamps.length ? Math.max(...timestamps) : null };
    // Do not adopt from a partial listing whose unseen entries could make the match ambiguous.
    if (listing.has_more) return { ...outcome(snapshot, 'font_recovery_list_incomplete'), recoveryDiagnostics };
    if (candidates.length !== 1) return { ...outcome(snapshot, candidates.length ? 'font_recovery_ambiguous' : 'font_recovery_not_found'), recoveryDiagnostics };
    const fileId = candidates[0].id;
    const metadata = await fetchJson(c, `${API}/files/${encodeURIComponent(fileId)}`, { headers });
    if (metadata?.id !== fileId || !matches(metadata) || metadata.expires_at != null || metadata.status === 'error') fail('font_recovery_metadata_mismatch');
    await current(c, task);
    const remaining = c.deadline - c.now() - 500;
    if (remaining < 1000) fail('font_download_deferred');
    const signal = AbortSignal.timeout(Math.floor(Math.min(WINDOW, remaining)));
    let response;
    try { response = await c.fetch(`${API}/files/${encodeURIComponent(fileId)}/content`, { headers, redirect: 'manual', signal }); }
    catch { fail('font_download_failed'); }
    if (response.status >= 300 && response.status < 400) { cancelQuietly(response.body); fail('font_private_redirect_rejected'); }
    if (!response.ok) { cancelQuietly(response.body); throw new RemoteError('font_recovery_http_error', response.status); }
    const bytes = await readFontBody(c, response, snapshot.asset, signal, WINDOW, false);
    validateFont(bytes, snapshot.asset);
    const ready = { ...snapshot, stage: 'ready', fileId, verifiedAt: c.now(), recoveredReadOnly: true };
    const saved = await transition(c, task, row, ready, 'font_ready');
    if (!saved) return { state: 'pending', errorCode: 'font_setup_state_changed', recoveryDiagnostics };
    return { ...outcome(ready), recoveryDiagnostics };
  } catch (error) {
    const errorCode = codeOf(error);
    const transient = ['network_unknown','response_read_unknown','invalid_response_json','pump_deadline_exhausted',
      'font_download_failed','font_download_deferred'].includes(errorCode) || error.status >= 500 || [408, 429].includes(error.status);
    await transition(c, task, row, snapshot, 'font_upload_unknown', errorCode);
    // The stage remains unknown even while a caller retries READS. Never turn a
    // recovery error into a planned upload, expose candidate metadata, or resubmit.
    return { ...outcome(snapshot, errorCode), ...(transient ? { state: 'pending' } : {}),
      ...(recoveryDiagnostics ? { recoveryDiagnostics } : {}) };
  }
}

// UploadCreateParams in the official Python/Node SDKs uses FilePurpose, including
// user_data. Parts use FormData.data; complete accepts ordered part_ids and md5.
// https://github.com/openai/openai-python/blob/main/src/openai/types/upload_create_params.py
async function multipartPost(c, task, row, snapshot, headers, operation, path, body) {
  if (c.deadline - c.now() < 12_000) return { outcome: outcome(snapshot) };
  const stage = operation === 'create' ? 'creating_upload' : operation === 'complete' ? 'completing_upload' : 'uploading_part';
  const inFlight = { ...snapshot, stage, operation, postStartedAt: c.now() };
  const claimed = await transition(c, task, row, inFlight, `font_${stage}`);
  if (!claimed) return { outcome: { state: 'pending', errorCode: 'font_setup_state_changed' } };
  try {
    const multipart = body instanceof FormData;
    const response = await fetchJson(c, `${API}${path}`, { method: 'POST',
      headers: multipart ? headers : { ...headers, 'Content-Type': 'application/json' },
      body: multipart ? body : JSON.stringify(body) });
    return { response, claimed, inFlight };
  } catch (error) {
    const errorCode = codeOf(error);
    const beforePost = errorCode === 'pump_deadline_exhausted' && !error.status;
    const rejected = error.status >= 400 && error.status < 500 && error.status !== 408;
    const next = beforePost ? snapshot : { ...inFlight, stage: rejected ? 'failed' : 'unknown' };
    await transition(c, task, claimed, next, beforePost ? 'font_multipart' : rejected ? 'font_failed' : 'font_upload_unknown', errorCode);
    return { outcome: outcome(next, errorCode) };
  }
}

async function saveMultipartReceipt(c, task, inFlight, next, errorCode = null) {
  // Save this precise operation's known identity even after lease loss. Advancing
  // to another operation still requires a fresh lease/cancel/owner/epoch claim.
  return first(c, `UPDATE tasks SET request_json=?,error_code=?,updated_at=?,
      state=CASE WHEN active=1 AND cancel_requested=0 THEN ? ELSE state END
    WHERE id=? AND owner_openid=? AND epoch=? AND response_id IS NULL
      AND event_key='acceptance-font-setup:'||id AND input_text=?
      AND EXISTS(SELECT 1 FROM sessions s WHERE s.id=1 AND s.kind='private' AND s.owner_openid=tasks.owner_openid)
      AND json_extract(request_json,'$.version')=2 AND json_extract(request_json,'$.uploadMode')='multipart'
      AND json_extract(request_json,'$.projectId')=? AND json_extract(request_json,'$.asset.sha256')=?
      AND json_extract(request_json,'$.operation')=? AND json_extract(request_json,'$.postStartedAt')=?
      AND json_extract(request_json,'$.nextPart')=? AND json_extract(request_json,'$.uploadId') IS ?
      AND json_extract(request_json,'$.stage') IN ('creating_upload','uploading_part','completing_upload','unknown') RETURNING *`,
  [JSON.stringify(next), errorCode, c.now(), next.stage === 'unknown' ? 'font_upload_unknown' : next.stage === 'verify' ? 'font_verifying' : 'font_multipart',
    task.id, task.owner_openid, task.epoch, MULTIPART_TEXT, inFlight.projectId, inFlight.asset.sha256,
    inFlight.operation, inFlight.postStartedAt, inFlight.nextPart, inFlight.uploadId || null]);
}

async function registerMultipart(c, task, row, snapshot, headers) {
  if (['creating_upload','uploading_part','completing_upload'].includes(snapshot.stage)) {
    if (c.now() - snapshot.postStartedAt < WINDOW) return outcome(snapshot);
    const unknown = { ...snapshot, stage: 'unknown' };
    await transition(c, task, row, unknown, 'font_upload_unknown', 'font_multipart_interrupted');
    return outcome(unknown, 'font_multipart_interrupted');
  }
  if (snapshot.stage === 'planned') {
    const result = await multipartPost(c, task, row, snapshot, headers, 'create', '/uploads', {
      filename: snapshot.asset.filename, bytes: snapshot.asset.bytes, mime_type: 'font/ttf', purpose: 'user_data',
    });
    if (result.outcome) return result.outcome;
    const upload = result.response;
    const valid = RESOURCE_ID.test(upload?.id || '') && upload.object === 'upload' && upload.status === 'pending'
      && upload.filename === snapshot.asset.filename && upload.bytes === snapshot.asset.bytes && upload.purpose === 'user_data'
      && Number.isSafeInteger(upload.created_at) && upload.created_at > 0 && upload.created_at <= Math.floor(c.now() / 1000) + 60
      && Number.isSafeInteger(upload.expires_at) && upload.expires_at > Math.floor(c.now() / 1000);
    const next = { ...result.inFlight, stage: valid ? 'parts' : 'unknown',
      ...(RESOURCE_ID.test(upload?.id || '') ? { uploadId: upload.id } : {}),
      ...(valid ? { uploadCreatedAt: upload.created_at, uploadExpiresAt: upload.expires_at } : {}) };
    row = await saveMultipartReceipt(c, task, result.inFlight, next, valid ? null : 'font_upload_metadata_invalid');
    if (!row || !valid) return outcome(next, valid ? 'font_setup_state_changed' : 'font_upload_metadata_invalid');
    snapshot = next;
  }
  if (snapshot.stage !== 'parts' || !RESOURCE_ID.test(snapshot.uploadId || '')
    || !Number.isSafeInteger(snapshot.uploadExpiresAt)) fail('font_snapshot_invalid');
  if (Math.floor(c.now() / 1000) >= snapshot.uploadExpiresAt) {
    const failed = { ...snapshot, stage: 'failed' };
    await transition(c, task, row, failed, 'font_failed', 'font_multipart_expired');
    return outcome(failed, 'font_multipart_expired');
  }
  await current(c, task);
  const total = Math.ceil(snapshot.asset.bytes / PART_BYTES);
  if (snapshot.nextPart < total) {
    if (c.deadline - c.now() < 15_000) return outcome(snapshot);
    let bytes;
    try { bytes = await downloadFont(c, snapshot.asset); validateFont(bytes, snapshot.asset); }
    catch (error) {
      const errorCode = codeOf(error);
      const temporary = ['font_download_failed','font_download_deferred'].includes(errorCode);
      const next = temporary ? snapshot : { ...snapshot, stage: 'failed' };
      await transition(c, task, row, next, temporary ? 'font_multipart' : 'font_failed', errorCode);
      return outcome(next, errorCode);
    }
    const md5 = createHash('md5').update(bytes).digest('hex');
    if (snapshot.md5 && snapshot.md5 !== md5) fail('font_snapshot_invalid');
    if (!snapshot.md5) {
      const next = { ...snapshot, md5 };
      row = await transition(c, task, row, next, 'font_multipart');
      if (!row) return { state: 'pending', errorCode: 'font_setup_state_changed' };
      snapshot = next;
    }
    for (let sent = 0; sent < 2 && snapshot.nextPart < total; sent++) {
      if (c.deadline - c.now() < 12_000) return outcome(snapshot);
      const index = snapshot.nextPart;
      const form = new FormData();
      form.set('data', new Blob([bytes.subarray(index * PART_BYTES, Math.min(bytes.length, (index + 1) * PART_BYTES))],
        { type: 'application/octet-stream' }), `${snapshot.asset.filename}.part${index + 1}`);
      const result = await multipartPost(c, task, row, snapshot, headers, `part:${index}`,
        `/uploads/${encodeURIComponent(snapshot.uploadId)}/parts`, form);
      if (result.outcome) return result.outcome;
      const part = result.response;
      const valid = RESOURCE_ID.test(part?.id || '') && part.object === 'upload.part' && part.upload_id === snapshot.uploadId
        && !snapshot.partIds.includes(part.id);
      const next = valid ? { ...result.inFlight, stage: 'parts', partIds: [...snapshot.partIds, part.id], nextPart: index + 1 }
        : { ...result.inFlight, stage: 'unknown' };
      row = await saveMultipartReceipt(c, task, result.inFlight, next, valid ? null : 'font_part_response_invalid');
      if (!row || !valid) return outcome(next, valid ? 'font_setup_state_changed' : 'font_part_response_invalid');
      snapshot = next;
      await current(c, task);
    }
    bytes = null;
    if (snapshot.nextPart < total) return outcome(snapshot);
  }
  if (!/^[a-f0-9]{32}$/.test(snapshot.md5 || '')) fail('font_snapshot_invalid');
  const result = await multipartPost(c, task, row, snapshot, headers, 'complete',
    `/uploads/${encodeURIComponent(snapshot.uploadId)}/complete`, { part_ids: snapshot.partIds, md5: snapshot.md5 });
  if (result.outcome) return result.outcome;
  const completed = result.response;
  const valid = completed?.id === snapshot.uploadId && completed.object === 'upload' && completed.status === 'completed'
    && completed.bytes === snapshot.asset.bytes && completed.filename === snapshot.asset.filename && completed.purpose === 'user_data'
    && FILE_ID.test(completed.file?.id || '');
  const next = { ...result.inFlight, stage: valid ? 'verify' : 'unknown', ...(valid ? { fileId: completed.file.id } : {}) };
  row = await saveMultipartReceipt(c, task, result.inFlight, next, valid ? null : 'font_complete_response_invalid');
  if (!row || !valid) return outcome(next, valid ? 'font_setup_state_changed' : 'font_complete_response_invalid');
  try { await current(c, task); } catch { return outcome(next, 'font_setup_state_changed'); }
  return verifyFile(c, task, row, next, headers);
}

/** Run only in the private Singapore Engine, on the explicitly named internal setup task.
 * Files API: purpose=user_data without expires_after persists until manually deleted.
 * https://developers.openai.com/api/reference/resources/files/methods/create
 */
export async function registerWorkspaceFont(c, task, suppliedHeaders, asset) {
  const setup = { ...c, deadline: Math.min(c.deadline ?? Infinity, c.now() + WINDOW) };
  const headers = privateHeaders(c, suppliedHeaders);
  let row;
  try { row = await current(setup, task); } catch (error) { return { state: 'failed', errorCode: codeOf(error) }; }
  const expected = row.input_text === COMPACT_TEXT ? COMPACT_CJK_FONT : CJK_FONT;
  const pinned = reviewedAsset(asset ?? expected, expected);
  let snapshot;
  if (row.request_json === null) {
    if (row.state !== 'queued') return { state: 'failed', errorCode: 'font_setup_state_invalid' };
    const multipart = row.input_text === MULTIPART_TEXT;
    if (multipart && Math.ceil(pinned.bytes / PART_BYTES) > 7) return { state: 'failed', errorCode: 'font_asset_invalid' };
    snapshot = { kind: 'qqbot_cjk_font_setup', version: multipart ? 2 : 1, projectId: c.env.OPENAI_PROJECT_ID, asset: pinned, stage: 'planned',
      ...(multipart ? { uploadMode: 'multipart', partBytes: PART_BYTES, partIds: [], nextPart: 0 } : {}) };
    row = await transition(setup, task, row, snapshot, 'font_downloading');
    if (!row) return { state: 'pending', errorCode: 'font_setup_state_changed' };
  } else snapshot = snapshotOf(row, pinned, c.env.OPENAI_PROJECT_ID);
  if (snapshot.stage === 'unknown') return snapshot.recoverReadOnly === true
    ? recoverReadOnly(setup, task, row, snapshot, headers) : outcome(snapshot, row.error_code);
  if (snapshot.stage === 'ready' || snapshot.stage === 'failed') return outcome(snapshot, row.error_code);
  if (snapshot.fileId) return verifyFile(setup, task, row, snapshot, headers);
  if (snapshot.version === 2) return registerMultipart(setup, task, row, snapshot, headers);
  if (snapshot.stage === 'uploading') {
    if (c.now() - snapshot.postStartedAt < WINDOW) return outcome(snapshot);
    const unknown = { ...snapshot, stage: 'unknown' };
    await transition(setup, task, row, unknown, 'font_upload_unknown', 'font_upload_interrupted');
    return outcome(unknown, 'font_upload_interrupted');
  }
  let bytes;
  try { bytes = await downloadFont(setup, pinned); validateFont(bytes, pinned); }
  catch (error) {
    const errorCode = codeOf(error);
    const permanent = !['font_download_failed', 'font_download_deferred'].includes(errorCode);
    const next = permanent ? { ...snapshot, stage: 'failed' } : snapshot;
    await transition(setup, task, row, next, permanent ? 'font_failed' : 'font_downloading', errorCode);
    return outcome(next, errorCode);
  }
  if (setup.deadline - c.now() < 2000) return outcome(snapshot, 'font_upload_deferred');
  const form = new FormData();
  form.set('purpose', 'user_data');
  form.set('file', new Blob([bytes], { type: 'font/ttf' }), pinned.filename);
  bytes = null;
  const uploading = { ...snapshot, stage: 'uploading', postStartedAt: c.now() };
  const claimed = await transition(setup, task, row, uploading, 'font_submitting');
  if (!claimed) return { state: 'pending', errorCode: 'font_setup_state_changed' };
  let created;
  try { created = await fetchJson(setup, `${API}/files`, { method: 'POST', headers, body: form }); }
  catch (error) {
    const errorCode = codeOf(error);
    const beforePost = errorCode === 'pump_deadline_exhausted' && !error.status;
    const rejected = error.status >= 400 && error.status < 500 && error.status !== 408;
    const next = beforePost ? snapshot : { ...uploading, stage: rejected ? 'failed' : 'unknown' };
    await transition(setup, task, claimed, next, beforePost ? 'font_downloading' : rejected ? 'font_failed' : 'font_upload_unknown', errorCode);
    return outcome(next, errorCode);
  }
  if (!FILE_ID.test(created?.id || '')) {
    const unknown = { ...uploading, stage: 'unknown' };
    await transition(setup, task, claimed, unknown, 'font_upload_unknown', 'font_upload_id_missing');
    return outcome(unknown, 'font_upload_id_missing');
  }
  const verifying = { ...uploading, stage: 'verify', fileId: created.id };
  // A known upload ID may be recorded after lease loss; it can only complete this
  // exact claimed upload snapshot, never authorize another upload or user task.
  const saved = await first(setup, `UPDATE tasks SET request_json=?,state='font_verifying',error_code=NULL,updated_at=?
    WHERE id=? AND owner_openid=? AND epoch=? AND response_id IS NULL
      AND event_key='acceptance-font-setup:'||id AND input_text=? AND state IN ('font_submitting','font_upload_unknown')
      AND EXISTS(SELECT 1 FROM sessions s WHERE s.id=1 AND s.kind='private' AND s.owner_openid=tasks.owner_openid)
      AND json_extract(request_json,'$.kind')='qqbot_cjk_font_setup'
      AND json_extract(request_json,'$.projectId')=? AND json_extract(request_json,'$.asset.sha256')=?
      AND json_extract(request_json,'$.asset.bytes')=? AND json_extract(request_json,'$.postStartedAt')=?
      AND json_extract(request_json,'$.fileId') IS NULL RETURNING *`,
  [JSON.stringify(verifying), c.now(), task.id, task.owner_openid, task.epoch, row.input_text,
    snapshot.projectId, pinned.sha256, pinned.bytes, uploading.postStartedAt]);
  if (!saved) return outcome(verifying, 'font_setup_state_changed');
  try { await current(setup, task); } catch { return outcome(verifying, 'font_setup_state_changed'); }
  return verifyFile(setup, task, saved, verifying, headers);
}
