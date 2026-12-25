#include "Fishing/FishingComponent.h"
#include "Fishing/FishingRodComponent.h"
#include "Fishing/FishingLineComponent.h"
#include "Fishing/FishingInventoryComponent.h"
#include "Core/FishingPlayerState.h"
#include "GameFramework/Pawn.h"
#include "GameFramework/PlayerController.h"

UFishingComponent::UFishingComponent()
{
    PrimaryComponentTick.bCanEverTick = true;
}

void UFishingComponent::BeginPlay()
{
    Super::BeginPlay();
    ResetToIdle();
}

void UFishingComponent::TickComponent(float DeltaTime, ELevelTick TickType, FActorComponentTickFunction* ThisTickFunction)
{
    Super::TickComponent(DeltaTime, TickType, ThisTickFunction);

    StateTimer += DeltaTime;

    switch (State)
    {
    case EFishingState::CASTING:
        if (StateTimer >= CastDuration)
        {
            PrepareNextFish();
            SetState(EFishingState::WAITING);
        }
        break;

    case EFishingState::WAITING:
        if (StateTimer >= WaitDuration)
        {
            SetState(EFishingState::BITE);
        }
        break;

    case EFishingState::BITE:
        if (StateTimer >= BiteWindowDuration)
        {
            // Missed bite -> require re-cast.
            ResetToIdle();
        }
        break;

    case EFishingState::FIGHTING:
        TimingBarPos += TimingBarDir * TimingBarSpeed * DeltaTime;
        if (TimingBarPos >= 1.0f)
        {
            TimingBarPos = 1.0f;
            TimingBarDir = -1.0f;
        }
        else if (TimingBarPos <= 0.0f)
        {
            TimingBarPos = 0.0f;
            TimingBarDir = 1.0f;
        }

        // Gentle passive recovery + stronger steadying when holding LT/L2
        if (UFishingLineComponent* Line = GetOwner()->FindComponentByClass<UFishingLineComponent>())
        {
            const float DecayRate = (PendingTensionAxis > 0.25f) ? -0.26f : -0.10f;
            Line->AddTension(DecayRate * DeltaTime);
        }
        break;

    case EFishingState::CATCHING:
        if (StateTimer >= CatchingDuration)
        {
            if (UFishingInventoryComponent* Inv = GetOwner()->FindComponentByClass<UFishingInventoryComponent>())
            {
                Inv->AddCatch(ActiveFish);
            }
            if (const APawn* OwnerPawn = Cast<APawn>(GetOwner()))
            {
                if (AFishingPlayerState* PS = OwnerPawn->GetPlayerState<AFishingPlayerState>())
                {
                    PS->RecordCatch(ActiveFish.WeightKg);
                }
            }
            OnFishCaught.Broadcast(ActiveFish);
            if (bSingleRoundLockedMode)
            {
                bRoundCompleted = true;
            }
            SetState(EFishingState::SUCCESS);
        }
        break;

    case EFishingState::SUCCESS:
        if (!bSingleRoundLockedMode && StateTimer >= CelebrateDuration)
        {
            // After 8s celebration, reset so player must re-cast.
            ResetToIdle();
        }
        break;

    case EFishingState::IDLE:
    default:
        break;
    }
}

void UFishingComponent::RequestCastOrStrike()
{
    RequestCastWithStrength(0.50f);
}

void UFishingComponent::RequestCastWithStrength(float CastStrength)
{
    if (bSingleRoundLockedMode && bRoundCompleted)
    {
        return;
    }

    if (State == EFishingState::IDLE)
    {
        const float ClampedStrength = FMath::Clamp(CastStrength, 0.0f, 1.0f);
        CastDistance = FMath::Lerp(420.0f, 1150.0f, ClampedStrength);
        if (UFishingLineComponent* Line = GetOwner()->FindComponentByClass<UFishingLineComponent>())
        {
            const FVector Forward = GetOwner()->GetActorForwardVector();
            const FVector CastTarget = GetOwner()->GetActorLocation() + Forward * CastDistance;
            Line->CastTo(CastTarget);
        }
        SetState(EFishingState::CASTING);
        return;
    }

    if (State == EFishingState::BITE)
    {
        FightProgress = FightStartProgress;
        TimingBarPos = 0.05f;
        TimingBarDir = 1.0f;
        SetState(EFishingState::FIGHTING);
        return;
    }

    if (State == EFishingState::FIGHTING)
    {
        EvaluatePullAction();
    }
}

void UFishingComponent::RequestHook()
{
    if (State == EFishingState::BITE || State == EFishingState::FIGHTING)
    {
        RequestCastOrStrike();
    }
}

void UFishingComponent::RequestCancel()
{
    if (bSingleRoundLockedMode && bRoundCompleted)
    {
        return;
    }

    if (State != EFishingState::IDLE)
    {
        ResetToIdle();
    }
}

void UFishingComponent::ApplyReelInput(float ReelAxis, float TensionAxis)
{
    PendingReelAxis = ReelAxis;
    PendingTensionAxis = TensionAxis;

    const bool bReelActive = ReelAxis > 0.55f;
    if (bReelActive && !bPrevReelActive && State == EFishingState::FIGHTING)
    {
        EvaluatePullAction();
    }
    bPrevReelActive = bReelActive;
}

bool UFishingComponent::IsMovementLocked() const
{
    return State != EFishingState::IDLE;
}

void UFishingComponent::SetState(EFishingState NewState)
{
    if (State == NewState)
    {
        return;
    }

    const EFishingState OldState = State;
    State = NewState;
    StateTimer = 0.0f;
    OnFishingStateChanged.Broadcast(OldState, NewState);
}

void UFishingComponent::PrepareNextFish()
{
    const int32 SpeciesIdx = FMath::RandRange(0, 7);
    ActiveFish.Species = static_cast<EFishSpecies>(SpeciesIdx);
    ActiveFish.DisplayName = GetSpeciesDisplayName(ActiveFish.Species);
    ActiveFish.WeightKg = GetSpeciesWeightKg(ActiveFish.Species);
    ActiveFish.CaughtAtWorldSeconds = GetWorld() ? GetWorld()->GetTimeSeconds() : 0.0f;

    WaitDuration = FMath::FRandRange(2.0f, 3.8f);
    TimingZoneCenter = FMath::FRandRange(0.24f, 0.76f);
    TimingZoneWidth = FMath::Clamp(0.26f - SpeciesIdx * 0.010f, 0.16f, 0.26f);
    TimingBarSpeed = 0.88f + SpeciesIdx * 0.07f;
}

void UFishingComponent::ResetToIdle()
{
    FightProgress = 0.0f;
    TimingBarPos = 0.0f;
    if (UFishingLineComponent* Line = GetOwner()->FindComponentByClass<UFishingLineComponent>())
    {
        Line->ResetLine();
    }
    if (UFishingRodComponent* Rod = GetOwner()->FindComponentByClass<UFishingRodComponent>())
    {
        Rod->SetBendRatio(0.0f);
    }
    SetState(EFishingState::IDLE);
}

void UFishingComponent::EvaluatePullAction()
{
    const float HalfZone = TimingZoneWidth * 0.5f;
    const bool bInSweetSpot = FMath::Abs(TimingBarPos - TimingZoneCenter) <= HalfZone;

    UFishingLineComponent* Line = GetOwner()->FindComponentByClass<UFishingLineComponent>();
    UFishingRodComponent* Rod = GetOwner()->FindComponentByClass<UFishingRodComponent>();

    if (bInSweetSpot)
    {
        ++PullActionCount;
        bLastPullGood = true;
        FightProgress = FMath::Clamp(FightProgress + FightGoodPullGain, 0.0f, 1.0f);
        // Shift the sweet-spot slightly after each pull for rhythmic multi-pull gameplay
        TimingZoneCenter = FMath::FRandRange(0.20f, 0.80f);
        if (Rod)
        {
            Rod->SetBendRatio(0.45f + FightProgress * 0.45f);
        }
        if (FightProgress >= 1.0f)
        {
            SetState(EFishingState::CATCHING);
        }
    }
    else
    {
        ++PullActionCount;
        bLastPullGood = false;
        if (bSingleRoundLockedMode)
        {
            FightProgress = FMath::Clamp(FightProgress - 0.06f, FightStartProgress, 1.0f);
        }
        if (Line)
        {
            Line->AddTension(FightBadPullTension);
            if (!bSingleRoundLockedMode && Line->IsSnapped())
            {
                if (const APawn* OwnerPawn = Cast<APawn>(GetOwner()))
                {
                    if (AFishingPlayerState* PS = OwnerPawn->GetPlayerState<AFishingPlayerState>())
                    {
                        PS->RecordMiss();
                    }
                }
                ResetToIdle();
                return;
            }
        }
        if (Rod)
        {
            Rod->SetBendRatio(0.95f);
        }
    }
}

int32 UFishingComponent::GetPullsRemaining() const
{
    if (FightGoodPullGain <= KINDA_SMALL_NUMBER) return 0;
    return FMath::Max(0, FMath::CeilToInt((1.0f - FightProgress) / FightGoodPullGain));
}

float UFishingComponent::GetSpeciesWeightKg(EFishSpecies Species)
{
    switch (Species)
    {
    case EFishSpecies::Anchovy:   return 0.6f;
    case EFishSpecies::Clownfish: return 0.9f;
    case EFishSpecies::Angelfish: return 1.2f;
    case EFishSpecies::Koi:       return 1.8f;
    case EFishSpecies::Mackerel:  return 2.2f;
    case EFishSpecies::BlueTang:  return 3.1f;
    case EFishSpecies::Salmon:    return 4.4f;
    case EFishSpecies::Tuna:      return 6.8f;
    default:                      return 1.0f;
    }
}

FText UFishingComponent::GetSpeciesDisplayName(EFishSpecies Species)
{
    switch (Species)
    {
    case EFishSpecies::Anchovy:   return NSLOCTEXT("Fishing", "Anchovy", "Anchovy");
    case EFishSpecies::Clownfish: return NSLOCTEXT("Fishing", "Clownfish", "Clownfish");
    case EFishSpecies::Angelfish: return NSLOCTEXT("Fishing", "Angelfish", "Angelfish");
    case EFishSpecies::Koi:       return NSLOCTEXT("Fishing", "Koi", "Koi");
    case EFishSpecies::Mackerel:  return NSLOCTEXT("Fishing", "Mackerel", "Mackerel");
    case EFishSpecies::BlueTang:  return NSLOCTEXT("Fishing", "BlueTang", "Blue Tang");
    case EFishSpecies::Salmon:    return NSLOCTEXT("Fishing", "Salmon", "Salmon");
    case EFishSpecies::Tuna:      return NSLOCTEXT("Fishing", "Tuna", "Tuna");
    default:                      return NSLOCTEXT("Fishing", "Fish", "Fish");
    }
}
