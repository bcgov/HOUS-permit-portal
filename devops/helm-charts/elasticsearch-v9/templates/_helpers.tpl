{{/* HelmForge 2.1.1 forces security on for production-ha. Honor the explicit
     security setting while retaining that profile's quorum and scheduling rules. */}}
{{- define "elasticsearch.security.enabled" -}}
{{- .Values.security.enabled -}}
{{- end -}}
