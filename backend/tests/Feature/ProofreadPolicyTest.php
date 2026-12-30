<?php

declare(strict_types=1);
use App\Models\Membership;
use App\Models\Module;
use App\Models\ModuleVersion;
use App\Models\Proofread;
use App\Models\Rule;
use App\Models\Subscription;
use App\Models\System;
use App\Models\User;
use App\Policies\ProofreadPolicy;
use App\Services\PermissionMap;
use Illuminate\Support\Facades\Gate;
use Tests\Support\ModelFixtures;
use Tests\Support\RoleFixtures;

test('viewAny allows system admins', function (): void {
    $system = System::factory()->create();
    $user = RoleFixtures::policyUser($system, admin: true);

    expect((new ProofreadPolicy())->viewAny($user, $system))->toBeTrue();
});

test('viewAny allows proofreaders', function (): void {
    $system = System::factory()->create();
    $user = RoleFixtures::policyUser($system, proofreader: true);

    expect((new ProofreadPolicy())->viewAny($user, $system))->toBeTrue();
});

test('viewAny allows system editors', function (): void {
    [$system, $module] = ModelFixtures::systemWithModule();
    ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create();
    $user = RoleFixtures::policyUser($system, module: $module);
    Subscription::query()->where('user_id', $user->id)->update(['editor' => true]);

    expect((new ProofreadPolicy())->viewAny($user, $system))->toBeTrue();
});

test('viewAny denies plain members', function (): void {
    $system = System::factory()->create();
    $user = RoleFixtures::policyUser($system);

    expect((new ProofreadPolicy())->viewAny($user, $system))->toBeFalse();
});

test('viewAny denies plain subscribers', function (): void {
    [$system, $module] = ModelFixtures::systemWithModule();
    ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create();
    $user = RoleFixtures::policyUser($system, module: $module);

    expect((new ProofreadPolicy())->viewAny($user, $system))->toBeFalse();
});

test('viewAny requires membership even with an editor subscription', function (): void {
    [$system, $module] = ModelFixtures::systemWithModule();
    ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create();
    $user = User::factory()->create();
    Subscription::factory()->for($user)->for($module)->editor()->create();

    expect((new ProofreadPolicy())->viewAny($user, $system))->toBeFalse();
});

test('a system admin can proofread a module without a subscription', function (): void {
    [$system, $module] = ModelFixtures::systemWithModule();
    ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create();
    $user = RoleFixtures::policyUser($system, admin: true);
    $policy = new ProofreadPolicy();

    expect($policy->canProofreadModule($user, $system, $module))->toBeTrue()
        ->and($policy->create($user, $system, $module))->toBeTrue();
});

test('a module editor can proofread their module', function (): void {
    [$system, $module] = ModelFixtures::systemWithModule();
    ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create();
    $user = RoleFixtures::policyUser($system, module: $module);
    Subscription::query()->where('user_id', $user->id)->update(['editor' => true]);

    expect((new ProofreadPolicy())->canProofreadModule($user, $system, $module))->toBeTrue()
        ->and((new ProofreadPolicy())->create($user, $system, $module))->toBeTrue();
});

test('create allows a proofreader who can view the module', function (): void {
    [$system, $module] = ModelFixtures::systemWithModule();
    ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create();
    $user = RoleFixtures::policyUser($system, proofreader: true, module: $module);

    expect((new ProofreadPolicy())->create($user, $system, $module))->toBeTrue();
});

test('a flagged subscriber can proofread a subscribed module even while editing another', function (): void {
    [$system, $module] = ModelFixtures::systemWithModule();
    ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create();
    $other = Module::factory()->for($system)->create();
    $user = RoleFixtures::policyUser($system, proofreader: true, module: $module);
    Subscription::factory()->for($user)->for($other)->editor()->create();

    expect((new ProofreadPolicy())->create($user, $system, $module))->toBeTrue();
});

test('an editor of another module cannot proofread a subscribed module without the flag', function (): void {
    [$system, $module] = ModelFixtures::systemWithModule();
    ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create();
    $other = Module::factory()->for($system)->create();
    $user = RoleFixtures::policyUser($system, module: $module);
    Subscription::factory()->for($user)->for($other)->editor()->create();

    expect((new ProofreadPolicy())->canProofreadModule($user, $system, $module))->toBeFalse()
        ->and((new ProofreadPolicy())->create($user, $system, $module))->toBeFalse()
        ->and(resolve(PermissionMap::class)->module($user, $system, $module)['content.proofread'])->toBeFalse();
});

test('an editor loses implicit proofreading when the editor role is removed without the flag', function (): void {
    [$system, $module] = ModelFixtures::systemWithModule();
    ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create();
    $user = RoleFixtures::policyUser($system, module: $module);
    Subscription::query()->where('user_id', $user->id)->update(['editor' => true]);
    $policy = new ProofreadPolicy();

    expect($policy->create($user, $system, $module))->toBeTrue();

    Subscription::query()->where('user_id', $user->id)->update(['editor' => false]);

    expect($policy->create($user, $system, $module))->toBeFalse();
});

test('a demoted editor with the explicit proofreader flag keeps proofreading their subscribed module', function (): void {
    [$system, $module] = ModelFixtures::systemWithModule();
    ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create();
    $user = RoleFixtures::policyUser($system, proofreader: true, module: $module);
    $subscription = Subscription::query()->where('user_id', $user->id)->firstOrFail();
    Subscription::query()->whereKey($subscription->id)->update(['editor' => true]);
    $policy = new ProofreadPolicy();

    expect($policy->create($user, $system, $module))->toBeTrue();

    Subscription::query()->whereKey($subscription->id)->update(['editor' => false]);

    expect(Membership::query()->where('user_id', $user->id)->where('system_id', $system->id)->value('proofreader'))->toBeTrue()
        ->and($policy->canProofreadModule($user, $system, $module))->toBeTrue()
        ->and($policy->create($user, $system, $module))->toBeTrue()
        ->and(resolve(PermissionMap::class)->module($user, $system, $module)['content.proofread'])->toBeTrue();
});

test('an explicit proofreader flag does not grant module access after the subscription is removed', function (): void {
    [$system, $module] = ModelFixtures::systemWithModule();
    ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create();
    $user = RoleFixtures::policyUser($system, proofreader: true, module: $module);
    $subscription = Subscription::query()->where('user_id', $user->id)->firstOrFail();
    $policy = new ProofreadPolicy();

    expect($policy->create($user, $system, $module))->toBeTrue();

    $subscription->delete();

    expect(Membership::query()->where('user_id', $user->id)->where('system_id', $system->id)->value('proofreader'))->toBeTrue()
        ->and($policy->canProofreadModule($user, $system, $module))->toBeFalse()
        ->and($policy->create($user, $system, $module))->toBeFalse()
        ->and(resolve(PermissionMap::class)->module($user, $system, $module)['content.proofread'])->toBeFalse();
});

test('a system admin is treated as an automatic proofreader without the stored flag', function (): void {
    [$system, $module] = ModelFixtures::systemWithModule();
    ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create();
    $user = RoleFixtures::policyUser($system, admin: true, proofreader: false);
    $policy = new ProofreadPolicy();

    expect(Membership::query()->where('user_id', $user->id)->where('system_id', $system->id)->value('proofreader'))->toBeFalse()
        ->and($policy->canProofreadModule($user, $system, $module))->toBeTrue()
        ->and($policy->create($user, $system, $module))->toBeTrue();
});

test('an explicit proofreader without a subscription gets no proofread capability', function (): void {
    [$system, $module] = ModelFixtures::systemWithModule();
    ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create();
    $user = RoleFixtures::policyUser($system, proofreader: true);
    $policy = new ProofreadPolicy();

    expect($policy->canProofreadModule($user, $system, $module))->toBeFalse()
        ->and($policy->create($user, $system, $module))->toBeFalse()
        ->and(resolve(PermissionMap::class)->module($user, $system, $module)['content.proofread'])->toBeFalse();
});

test('a plain subscriber cannot proofread', function (): void {
    [$system, $module] = ModelFixtures::systemWithModule();
    ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create();
    $user = RoleFixtures::policyUser($system, module: $module);
    $policy = new ProofreadPolicy();

    expect($policy->canProofreadModule($user, $system, $module))->toBeFalse()
        ->and($policy->create($user, $system, $module))->toBeFalse();
});

test('a non-member with a subscription cannot proofread', function (): void {
    [$system, $module] = ModelFixtures::systemWithModule();
    ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create();
    $user = User::factory()->create();
    Subscription::factory()->for($user)->for($module)->create();

    expect((new ProofreadPolicy())->canProofreadModule($user, $system, $module))->toBeFalse();
});

test('create denies a proofreader who cannot view the module', function (): void {
    [$system, $module] = ModelFixtures::systemWithModule();
    ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create();
    $user = RoleFixtures::policyUser($system, proofreader: true);

    expect((new ProofreadPolicy())->create($user, $system, $module))->toBeFalse();
});

test('an unreleased module cannot be proofread even by a system admin', function (): void {
    [$system, $module] = ModelFixtures::systemWithModule();
    $admin = RoleFixtures::policyUser($system, admin: true);
    $policy = new ProofreadPolicy();

    expect($policy->canProofreadModule($admin, $system, $module))->toBeFalse()
        ->and($policy->create($admin, $system, $module))->toBeFalse()
        ->and(resolve(PermissionMap::class)->module($admin, $system, $module)['content.proofread'])->toBeFalse();
});

test('reset allows system admins and denies editors, plain members, and non-members', function (): void {
    [$system, $module] = ModelFixtures::systemWithModule();
    ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create();
    $policy = new ProofreadPolicy();
    $admin = RoleFixtures::policyUser($system, admin: true);
    $editor = RoleFixtures::policyUser($system, module: $module);
    Subscription::query()->where('user_id', $editor->id)->update(['editor' => true]);
    $member = RoleFixtures::policyUser($system, module: $module);
    $nonMember = User::factory()->create();

    expect($policy->reset($admin, $system))->toBeTrue()
        ->and($policy->reset($editor, $system))->toBeFalse()
        ->and($policy->reset($member, $system))->toBeFalse()
        ->and($policy->reset($nonMember, $system))->toBeFalse();
});

test('super_admin bypasses every proofread policy check through the gate', function (): void {
    [$system, $module] = ModelFixtures::systemWithModule();
    ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create();
    $rule = Rule::factory()->for($module)->create();
    $superAdmin = ModelFixtures::superAdmin();
    $proofread = Proofread::query()->create([
        'user_id' => $superAdmin->id,
        'system_id' => $system->id,
        'entity_type' => 'rule',
        'entity_id' => $rule->id,
    ]);

    expect(Gate::forUser($superAdmin)->allows('viewAny', [Proofread::class, $system]))->toBeTrue()
        ->and(Gate::forUser($superAdmin)->allows('create', [Proofread::class, $system, $module]))->toBeTrue()
        ->and(Gate::forUser($superAdmin)->allows('delete', [Proofread::class, $proofread, $system, $module]))->toBeTrue()
        ->and(Gate::forUser($superAdmin)->allows('reset', [Proofread::class, $system]))->toBeTrue();
});

test('create denies a plain member', function (): void {
    [$system, $module] = ModelFixtures::systemWithModule();
    ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create();
    $user = RoleFixtures::policyUser($system, module: $module);

    expect((new ProofreadPolicy())->create($user, $system, $module))->toBeFalse();
});

test('delete allows a proofreader removing their own proofread', function (): void {
    [$system, $module] = ModelFixtures::systemWithModule();
    ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create();
    $rule = Rule::factory()->for($module)->create();
    $user = RoleFixtures::policyUser($system, proofreader: true, module: $module);
    $proofread = Proofread::query()->create([
        'user_id' => $user->id,
        'system_id' => $system->id,
        'entity_type' => 'rule',
        'entity_id' => $rule->id,
    ]);

    expect((new ProofreadPolicy())->delete($user, $proofread, $system, $module))->toBeTrue();
});

test('delete denies removing another user proofread', function (): void {
    [$system, $module] = ModelFixtures::systemWithModule();
    ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create();
    $rule = Rule::factory()->for($module)->create();
    $owner = RoleFixtures::policyUser($system, proofreader: true, module: $module);
    $intruder = RoleFixtures::policyUser($system, proofreader: true, module: $module);
    $proofread = Proofread::query()->create([
        'user_id' => $owner->id,
        'system_id' => $system->id,
        'entity_type' => 'rule',
        'entity_id' => $rule->id,
    ]);

    expect((new ProofreadPolicy())->delete($intruder, $proofread, $system, $module))->toBeFalse();
});

test('delete denies a plain member', function (): void {
    [$system, $module] = ModelFixtures::systemWithModule();
    ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create();
    $rule = Rule::factory()->for($module)->create();
    $user = RoleFixtures::policyUser($system, module: $module);
    $proofread = Proofread::query()->create([
        'user_id' => $user->id,
        'system_id' => $system->id,
        'entity_type' => 'rule',
        'entity_id' => $rule->id,
    ]);

    expect((new ProofreadPolicy())->delete($user, $proofread, $system, $module))->toBeFalse();
});

test('delete denies a proofreader who cannot view the module', function (): void {
    [$system, $module] = ModelFixtures::systemWithModule();
    ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create();
    $rule = Rule::factory()->for($module)->create();
    $user = RoleFixtures::policyUser($system, proofreader: true);
    $proofread = Proofread::query()->create([
        'user_id' => $user->id,
        'system_id' => $system->id,
        'entity_type' => 'rule',
        'entity_id' => $rule->id,
    ]);

    expect((new ProofreadPolicy())->delete($user, $proofread, $system, $module))->toBeFalse();
});
