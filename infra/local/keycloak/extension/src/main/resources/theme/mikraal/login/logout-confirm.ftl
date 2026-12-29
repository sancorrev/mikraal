<#import "template.ftl" as layout>
<#import "ui.ftl" as ui>
<@layout.page title=msg("logoutConfirmTitle")>
<form action="${url.logoutConfirmAction}" method="post" novalidate class="screen-body">
<@layout.content>
<@layout.header><@ui.logo/></@layout.header>
<div class="account-titleBlock"><@ui.headline>${msg("logoutConfirmTitle")}</@ui.headline><p class="ui-subtitle">${msg("logoutConfirmHeader")}</p></div>
<input type="hidden" name="session_code" value="${logoutConfirm.code}">
</@layout.content>
<@layout.actions>
<@ui.submit name="confirmLogout" value="yes">${msg("doLogout")}</@ui.submit>
<#if !logoutConfirm.skipLink && ui.home()?has_content><@ui.buttonLink href=ui.home()>${msg("backToApplication")}</@ui.buttonLink></#if>
</@layout.actions>
</form>
</@layout.page>
