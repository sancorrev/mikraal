<#import "template.ftl" as layout>
<#import "ui.ftl" as ui>
<@layout.page title=msg("resetTitle")>
<form action="${url.loginAction}" method="post" novalidate class="screen-body">
<@layout.content>
<@layout.header><@ui.back href=url.loginUrl/></@layout.header>
<div class="account-titleBlock"><@ui.headline>${msg("resetTitle")}</@ui.headline><p class="ui-subtitle">${msg("resetText")}</p></div>
<#if !messagesPerField.existsError("username")><@layout.message/></#if>
<@ui.emailField name="username" value=(auth.attemptedUsername)!"" error=ui.errorOf("username")/>
</@layout.content>
<@layout.actions><@ui.submit>${msg("resetSubmit")}</@ui.submit></@layout.actions>
</form>
</@layout.page>
