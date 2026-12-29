<#import "pieces.ftl" as p>
<#macro emailLayout>
<!DOCTYPE html>
<html lang="${locale.toLanguageTag()}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"><title>${subject}</title></head>
<body style="margin:0;padding:0;background:${p.colours.gris};color:${p.colours.tinta};font-family:Inter,system-ui,-apple-system,'Segoe UI',Roboto,Arial,sans-serif;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${p.colours.gris};"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:480px;background:${p.colours.blanco};border-radius:16px;"><tr><td style="padding:32px 24px;font-size:17px;line-height:26px;">
<p style="margin:0 0 24px;font-size:22px;line-height:26px;font-weight:700;color:${p.colours.morado};">mikraal</p>
<#nested>
</td></tr></table>
</td></tr></table>
</body>
</html>
</#macro>

<#macro title><h1 style="margin:0 0 16px;font-size:30px;line-height:34px;font-weight:700;color:${p.colours.tinta};"><#nested></h1></#macro>
<#macro text><p style="margin:0 0 16px;"><#nested></p></#macro>
<#macro small><p style="margin:16px 0 0;font-size:15px;line-height:23px;color:${p.colours["tinta-suave"]};"><#nested></p></#macro>
<#macro button href><p style="margin:24px 0;"><a href="${href}" style="display:inline-block;padding:18px 28px;background:${p.colours.morado};color:${p.colours.blanco};font-size:17px;line-height:24px;font-weight:600;text-decoration:none;border-radius:${p.corner} ${p.corner} 0 ${p.corner};"><#nested></a></p></#macro>
<#-- For who cannot press the button: some email apps take it away. -->
<#macro address href><p style="margin:16px 0 0;font-size:15px;line-height:23px;color:${p.colours["tinta-suave"]};">${msg("addressHelp")}<br><a href="${href}" style="color:${p.colours.tinta};overflow-wrap:anywhere;word-break:break-all;">${href}</a></p></#macro>
